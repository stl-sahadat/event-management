export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Env {
  DB: D1Database;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      ...CORS_HEADERS,
    },
  });
}

function noStoreJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

function parseRows<T = Record<string, unknown>>(rows: Array<{ payload: string }>): T[] {
  return rows.map((r) => JSON.parse(r.payload) as T);
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      // Health Check
      if (path === "/health" || path === "/") {
        return json({
          status: "ok",
          runtime: "cloudflare-workers-d1",
          timestamp: new Date().toISOString(),
        });
      }

      // Events
      if (path === "/events" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM events ORDER BY schedule_start DESC",
        ).all<{ payload: string }>();
        return json(parseRows(results));
      }

      const eventDetailMatch = path.match(/^\/events\/([^/]+)$/);
      if (eventDetailMatch && request.method === "GET") {
        const id = decodeURIComponent(eventDetailMatch[1]);
        const row = await env.DB.prepare(
          "SELECT payload FROM event_details WHERE id = ?",
        )
          .bind(id)
          .first<{ payload: string }>();
        if (!row) return noStoreJson({ message: "Event not found" }, 404);
        return json(JSON.parse(row.payload));
      }

      // Dynamic Form Config for an Event
      const formEventMatch = path.match(/^\/forms\/event\/([^/]+)$/);
      if (formEventMatch && request.method === "GET") {
        const eventId = decodeURIComponent(formEventMatch[1]);
        const row = await env.DB.prepare(
          "SELECT payload FROM event_forms WHERE event_id = ?",
        )
          .bind(eventId)
          .first<{ payload: string }>();
        if (!row) return noStoreJson({ message: "Form not found" }, 404);
        return json(JSON.parse(row.payload));
      }

      // Public Application Submission -> persists into D1 form_submissions
      if (path === "/forms/submit" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const id = crypto.randomUUID();
        const trackingCode = `ASF-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
        const now = new Date().toISOString();
        const eventId = String(body.eventId || "");
        const mobile = String(body.mobile || "");

        await env.DB.prepare(
          "INSERT INTO form_submissions (id, tracking_code, event_id, mobile, status, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
          .bind(id, trackingCode, eventId, mobile, "PENDING", JSON.stringify(body), now)
          .run();

        return noStoreJson(
          {
            success: true,
            id,
            trackingCode,
            status: "PENDING",
            submittedAt: now,
          },
          201,
        );
      }

      // Track Form Status
      if (path === "/forms/status" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const trackingCode = String(body.trackingCode || body.applicationNo || "").trim();
        const mobile = String(body.mobile || "").trim();
        const row = await env.DB.prepare(
          "SELECT id, tracking_code, event_id, status, created_at FROM form_submissions WHERE tracking_code = ? OR mobile = ? ORDER BY created_at DESC LIMIT 1",
        )
          .bind(trackingCode, mobile)
          .first<{
            id: string;
            tracking_code: string;
            event_id: string;
            status: string;
            created_at: string;
          }>();

        if (!row) {
          return noStoreJson(
            { message: "কোনো আবেদন পাওয়া যায়নি। সঠিক ট্র্যাকিং নম্বর ও মোবাইল নম্বর দিন।" },
            404,
          );
        }
        return noStoreJson({
          id: row.id,
          trackingCode: row.tracking_code,
          eventId: row.event_id,
          status: row.status,
          submittedAt: row.created_at,
        });
      }

      // Articles / Blog
      if (path === "/articles" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM articles ORDER BY published_at DESC",
        ).all<{ payload: string }>();
        const data = parseRows(results);
        return json({ data, total: data.length, totalPages: 1 });
      }

      const articleMatch = path.match(/^\/articles\/([^/]+)$/);
      if (articleMatch && request.method === "GET") {
        const id = decodeURIComponent(articleMatch[1]);
        const row = await env.DB.prepare("SELECT payload FROM articles WHERE id = ?")
          .bind(id)
          .first<{ payload: string }>();
        if (!row) return noStoreJson({ message: "Article not found" }, 404);
        return json(JSON.parse(row.payload));
      }

      // Notices
      if (path === "/notices" && request.method === "GET") {
        const category = (url.searchParams.get("category") || "ALL").toUpperCase();
        const { results } = await env.DB.prepare(
          "SELECT payload FROM notices ORDER BY is_pinned DESC, created_at DESC",
        ).all<{ payload: string }>();
        let data = parseRows<Record<string, unknown>>(results);
        if (category !== "ALL") {
          data = data.filter(
            (n) => String(n.category || "").toUpperCase() === category,
          );
        }
        return json({ data, total: data.length, totalPages: 1 });
      }

      const noticeMatch = path.match(/^\/notices\/([^/]+)$/);
      if (noticeMatch && request.method === "GET") {
        const id = decodeURIComponent(noticeMatch[1]);
        const row = await env.DB.prepare("SELECT payload FROM notices WHERE id = ?")
          .bind(id)
          .first<{ payload: string }>();
        if (!row) return noStoreJson({ message: "Notice not found" }, 404);
        return json(JSON.parse(row.payload));
      }

      // Gallery Albums
      if (path === "/gallery/albums" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM gallery_albums",
        ).all<{ payload: string }>();
        const data = parseRows(results);
        return json({ data, total: data.length });
      }

      // Trainers
      if (path === "/trainers" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM trainers",
        ).all<{ payload: string }>();
        const data = parseRows(results);
        return json({ data });
      }

      // Resources
      if (path === "/resources" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM resources",
        ).all<{ payload: string }>();
        const items = parseRows(results);
        return json({ items });
      }

      const resourcePreviewMatch = path.match(/^\/resources\/([^/]+)\/preview$/);
      if (resourcePreviewMatch && request.method === "GET") {
        const id = decodeURIComponent(resourcePreviewMatch[1]);
        const row = await env.DB.prepare("SELECT payload FROM resources WHERE id = ?")
          .bind(id)
          .first<{ payload: string }>();
        const title = row ? String((JSON.parse(row.payload) as { title?: string }).title || "As-Sunnah Resource") : "As-Sunnah Resource";
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360"><rect width="600" height="360" fill="#062E22"/><rect x="24" y="24" width="552" height="312" rx="18" fill="none" stroke="#F4A340" stroke-opacity="0.45" stroke-width="2"/><text x="300" y="155" text-anchor="middle" fill="#D9F99D" font-family="sans-serif" font-size="16" font-weight="bold">AS-SUNNAH FOUNDATION DIGITAL RESOURCE</text><text x="300" y="195" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="14">${title.replace(/[<>&"]/g, "")}</text></svg>`;
        return new Response(svg, {
          status: 200,
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
            ...CORS_HEADERS,
          },
        });
      }

      // Circulars Ticker & Public List
      if (path === "/circulars/ticker" || path === "/circulars") {
        return json(path === "/circulars/ticker" ? [] : { data: [], total: 0 });
      }

      // Geographic Hierarchy Units
      if (path === "/geo/units" && request.method === "GET") {
        const type = url.searchParams.get("type") || "division";
        const parentId = url.searchParams.get("parentId");
        const query = parentId
          ? env.DB.prepare(
              "SELECT id, name, name_bn AS nameBn, type, parent_id AS parentId FROM geo_units WHERE type = ? AND parent_id = ? ORDER BY name ASC",
            ).bind(type, parentId)
          : env.DB.prepare(
              "SELECT id, name, name_bn AS nameBn, type, parent_id AS parentId FROM geo_units WHERE type = ? ORDER BY name ASC",
            ).bind(type);
        const { results } = await query.all();
        return json(results);
      }

      // Newsletter Subscription
      if (path === "/newsletter" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const contact = String(body.contact || body.email || body.mobile || "").trim();
        if (!contact) {
          return noStoreJson({ message: "অনুগ্রহ করে ইমেইল বা মোবাইল নম্বর দিন।" }, 400);
        }
        await env.DB.prepare(
          "INSERT INTO newsletter_subscribers (contact, created_at) VALUES (?, ?)",
        )
          .bind(contact, new Date().toISOString())
          .run();
        return noStoreJson({
          success: true,
          message: "নিউজলেটার সাবস্ক্রিপশন সফলভাবে সম্পন্ন হয়েছে।",
        });
      }

      // Contact Inquiry Form
      if (path === "/contact" && request.method === "POST") {
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        await env.DB.prepare(
          "INSERT INTO contact_inquiries (name, email, mobile, subject, message, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
          .bind(
            String(body.name || ""),
            String(body.email || ""),
            String(body.mobile || ""),
            String(body.subject || ""),
            String(body.message || ""),
            new Date().toISOString(),
          )
          .run();
        return noStoreJson(
          {
            success: true,
            message: "আপনার বার্তা সফলভাবে গ্রহণ করা হয়েছে।",
          },
          201,
        );
      }

      // Trainee Demo Login & Edge Session Support
      if (path === "/auth/trainee/demo-login" && request.method === "POST") {
        const demoToken = `demo-trainee-${crypto.randomUUID()}`;
        const demoCsrf = crypto.randomUUID().replace(/-/g, "");
        const headers = new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "x-trainee-session-token": demoToken,
          ...CORS_HEADERS,
        });
        headers.append(
          "Set-Cookie",
          `trainee_session=${demoToken}; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax`,
        );
        headers.append(
          "Set-Cookie",
          `trainee_csrf_token=${demoCsrf}; Max-Age=2592000; Path=/; SameSite=Lax`,
        );
        return new Response(
          JSON.stringify({
            verified: true,
            sessionToken: demoToken,
            profile: {
              id: "demo-trainee-imam",
              name: "মাওলানা আব্দুর রহমান (ডেমো ইমাম)",
              mobile: "+880170000029",
              is_verified_imam: true,
              portal_enabled: true,
              status: "ACTIVE",
            },
          }),
          { status: 201, headers },
        );
      }

      if (path === "/trainee/dashboard" && request.method === "GET") {
        const [{ results: evRows }, { results: resRows }] = await Promise.all([
          env.DB.prepare("SELECT payload FROM events ORDER BY schedule_start DESC LIMIT 3").all<{ payload: string }>(),
          env.DB.prepare("SELECT payload FROM resources LIMIT 4").all<{ payload: string }>(),
        ]);
        const evs = parseRows<Record<string, unknown>>(evRows);
        const resourcesList = parseRows<Record<string, unknown>>(resRows).map((r) => ({
          id: String(r.id || "res-1"),
          title: String(r.title || "খুতবা ও প্রশিক্ষণ সহায়িকা"),
          type: String(r.type || "KHUTBA_PDF"),
          topic: String(r.topic || "জুমার খুতবা ও দাওয়াহ"),
          publishDate: String(r.publishDate || r.createdAt || new Date().toISOString()),
          fileUrl: String(r.fileUrl || "#"),
          fileSize: Number(r.fileSize || 1024),
        }));
        return noStoreJson({
          profile: {
            id: "demo-trainee-imam",
            name: "মাওলানা আব্দুর রহমান",
            mobile: "+880170000029",
            district: "ঢাকা",
            category: "IMAM",
            imam_role: "খতীব ও ইমাম",
            is_verified_imam: true,
            totalPoints: 180,
            total_points: 180,
          },
          greeting: "আসসালামু আলাইকুম, মাওলানা আব্দুর রহমান! আস্-সুন্নাহ ট্রেইনি পোর্টালে স্বাগতম",
          unreadNotificationsCount: 1,
          nextClass: evs[0]
            ? {
                id: String(evs[0].id || "cls-demo-1"),
                title: String(evs[0].title || "ইমাম ও খতীব প্রশিক্ষণ সেশন"),
                trainingTitle: String(evs[0].title || "জাতীয় ইমাম ও খতীব প্রশিক্ষণ কর্মশালা"),
                scheduleStart: String(evs[0].scheduleStart || new Date().toISOString()),
                scheduleEnd: String(evs[0].scheduleEnd || new Date().toISOString()),
                type: "OFFLINE",
                venue: String(evs[0].venue || "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা"),
                joinUrl: "/trainee/classes",
                trainer: {
                  id: "trainer-1",
                  name: "শায়খ আহমাদুল্লাহ",
                  bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
                  photoUrl: "/images/events/sheikh-ahmadullah-dawah-training.jpg",
                },
                timeRemaining: "আসন্ন সেশন",
              }
            : null,
          monthlyReportStatus: {
            currentMonth: "ডিসেম্বর ২০২৬",
            status: "PENDING",
            deadline: "২০২৬-১২-৩১",
            daysRemaining: 18,
            pointsEarned: 50,
            isSubmitted: false,
          },
          gamification: {
            totalPoints: 180,
            badges: [
              {
                id: "badge-1",
                name: "সক্রিয় ইমাম",
                icon: "◆",
                description: "নিয়মিত প্রশিক্ষণ ও দাওয়াতি কার্যক্রমে অংশগ্রহণ",
                earnedAt: "২০২৬",
              },
            ],
            pointsHistory: [
              {
                id: "pt-1",
                date: "২০২৬-১২-০৯",
                title: "জাতীয় ইমাম কর্মশালায় অংশগ্রহণ",
                points: "+১০০ পয়েন্ট",
              },
              {
                id: "pt-2",
                date: "২০২৬-১২-০১",
                title: "মাসিক খুতবা ও দাওয়াহ রিপোর্ট",
                points: "+৮০ পয়েন্ট",
              },
            ],
          },
          trainings: evs.map((ev, idx) => ({
            id: String(ev.id),
            batchName: `ব্যাচ-${45 - idx}`,
            title: String(ev.title),
            enrollmentDate: "২০২৬-১১-১৫",
            venue: String(ev.venue || "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা"),
            schedule: String(ev.duration || "৩ দিন"),
            status: idx === 0 ? "চলমান" : "সম্পন্ন",
            progress: idx === 0 ? 65 : 100,
            completedModules: idx === 0 ? 4 : 6,
            totalModules: 6,
            trainers: [
              {
                id: "trainer-1",
                name: "শায়খ আহমাদুল্লাহ",
                bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
              },
            ],
          })),
          newResources: resourcesList,
        });
      }

      if (path === "/trainee/trainings" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM events ORDER BY schedule_start DESC LIMIT 5",
        ).all<{ payload: string }>();
        const evs = parseRows<Record<string, unknown>>(results);
        return noStoreJson({
          trainings: evs.map((ev, idx) => ({
            id: String(ev.id),
            batchName: `ব্যাচ-${45 - idx}`,
            title: String(ev.title),
            venue: String(ev.venue || "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা"),
            schedule: String(ev.duration || "৩ দিন"),
            status: idx === 0 ? "চলমান" : "সম্পন্ন",
            progress: idx === 0 ? 65 : 100,
            completedModules: idx === 0 ? 4 : 6,
            totalModules: 6,
          })),
        });
      }

      if (path === "/trainee/profile" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM events ORDER BY schedule_start DESC LIMIT 4",
        ).all<{ payload: string }>();
        const evs = parseRows<Record<string, unknown>>(results);
        return noStoreJson({
          profile: {
            id: "demo-trainee-imam",
            name: "মাওলানা আব্দুর রহমান",
            mobile: "+880170000029",
            email: "imam.abdurrahman@assunnah.org",
            category: "IMAM",
            status: "ACTIVE",
            imam_role: "খতীব ও ইমাম",
            is_verified_imam: true,
            total_points: 180,
            division: { nameBn: "ঢাকা বিভাগ" },
            district: { nameBn: "ঢাকা" },
            upazila: { nameBn: "বাড্ডা" },
            createdAt: "2026-01-15T09:00:00.000Z",
          },
          trainings: evs.map((ev, idx) => ({
            id: String(ev.id),
            batchName: `ব্যাচ-${45 - idx}`,
            title: String(ev.title),
            enrollmentDate: "২০২৬-১১-১৫",
            venue: String(ev.venue || "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা"),
            schedule: String(ev.duration || "৩ দিন"),
            status: idx === 0 ? "চলমান" : "সম্পন্ন",
            progress: idx === 0 ? 65 : 100,
            completedModules: idx === 0 ? 4 : 6,
            totalModules: 6,
            trainers: [
              {
                id: "trainer-1",
                name: "শায়খ আহমাদুল্লাহ",
                bio: "চেয়ারম্যান, আস্-সুন্নাহ ফাউন্ডেশন",
                contact: "সমন্বয় ডেস্ক · ০৯৬১০-০০১০৮৯",
              },
            ],
          })),
        });
      }

      if (path === "/trainee/classes" && request.method === "GET") {
        const { results } = await env.DB.prepare(
          "SELECT payload FROM events ORDER BY schedule_start DESC LIMIT 2",
        ).all<{ payload: string }>();
        const evs = parseRows<Record<string, unknown>>(results);
        return noStoreJson({
          upcomingClasses: evs.slice(0, 1).map((ev) => ({
            id: String(ev.id),
            title: String(ev.title),
            trainingTitle: "ইমাম ও খতীব দক্ষতা উন্নয়ন কর্মসূচি",
            batchName: "ব্যাচ-৪৫",
            scheduleStart: String(ev.scheduleStart || "2027-01-03T09:41:27.462Z"),
            scheduleEnd: String(ev.scheduleEnd || "2027-01-04T09:41:27.462Z"),
            type: "OFFLINE",
            venue: String(ev.venue || "আস-সুন্নাহ অডিটোরিয়াম, ঢাকা"),
            joinUrl: null,
            trainerName: "শায়খ আহমাদুল্লাহ",
            status: "SCHEDULED",
            duration: String(ev.duration || "২ দিন"),
          })),
          recordedClasses: [],
          attendance: {
            totalClasses: 6,
            attendedCount: 5,
            attendanceRate: 83,
            logs: [],
          },
        });
      }

      if (path === "/trainee/devices" && request.method === "GET") {
        return noStoreJson({
          devices: [
            {
              id: "device-current-session",
              deviceId: "browser-session",
              deviceName: "মোবাইল / ওয়েব ব্রাউজার",
              ipAddress: "যাচাইকৃত সেশন",
              lastActive: new Date().toISOString(),
              createdAt: "2026-11-15T09:00:00.000Z",
              isCurrent: true,
            },
          ],
        });
      }

      if (path === "/trainee/resources" && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT payload FROM resources").all<{ payload: string }>();
        return noStoreJson({ items: parseRows(results) });
      }

      if (
        (path === "/trainee/certificates" ||
          path === "/trainee/field-work" ||
          path === "/trainee/notifications") &&
        request.method === "GET"
      ) {
        return noStoreJson({ items: [], certificates: [], history: [], notifications: [] });
      }

      if (path === "/trainee/push/vapid-public-key" && request.method === "GET") {
        return noStoreJson({ enabled: false, publicKey: null });
      }

      if (path === "/trainee/logout" && request.method === "POST") {
        return noStoreJson({ success: true });
      }

      return noStoreJson({ message: "Not Found", path }, 404);
    } catch (error) {
      return noStoreJson(
        {
          message: "Internal Edge API Error",
          detail: error instanceof Error ? error.message : String(error),
        },
        500,
      );
    }
  },
};

export default worker;
