# As-Sunnah Foundation: Technical Operations Runbook & Incident Playbook

## প্রযুক্তিগত পরিচালনা নির্দেশিকা ও আপদকালীন প্লেবুক

**Document Version:** 1.0 (Production Handover)  
**Target Platform:** Linux Ubuntu 22.04 LTS / 24.04 LTS  
**Primary Audience:** DevOps Engineers, Platform Architects, Site Reliability Engineers (SRE), On-Call Engineers  
**System Criticality:** High (Production 99.5% Availability SLA)

---

## ১. প্ল্যাটফর্ম আর্কিটেকচার ও সার্ভিস পরিচিতি (System Overview)

প্ল্যাটফর্মটি মাইক্রোসার্ভিস-রেডি মডুলার মনোরিপো হিসেবে গঠিত:

```mermaid
graph TD
    Client[Web Browser / Mobile PWA] -->|HTTPS 443| Nginx[Nginx Reverse Proxy / Cloudflare]
    Nginx -->|Port 3000| NextWeb[Next.js 16 Web App]
    Nginx -->|Port 3001| NestAPI[NestJS REST API Engine]
    NestAPI -->|Port 5432| Postgres[(PostgreSQL 15 DB)]
    NestAPI -->|Port 6379| Redis[(Redis 7 Cache & Queue)]
    Worker[BullMQ Automation Worker] -->|Job Queue| Redis
    Worker -->|State Sync| Postgres
    Worker -->|SMS Gateway| SSLWireless[SSL Wireless / SMS Partner API]
```

| সার্ভিস (Service)         | পোর্ট (Port) | প্রসেস ম্যানেজার / কমান্ড                   | ডিরেক্টরি   |
| :----------------------- | :---------: | :--------------------------------------- | :--------- |
| **Next.js Web Frontend** |   `3000`    | `npm --prefix apps/web run start`        | `apps/web` |
| **NestJS Backend API**   |   `3001`    | `node apps/api/dist/main.js`             | `apps/api` |
| **BullMQ Worker**        |     N/A     | `node apps/api/dist/worker.js`           | `apps/api` |
| **PostgreSQL Database**  |   `5432`    | `systemctl status postgresql` / Docker   | `postgres` |
| **Redis Cache & BullMQ** |   `6379`    | `systemctl status redis-server` / Docker | `redis`    |

---

## ২. প্রোডাকশন ডেপ্লয়মেন্ট নির্দেশিকা (Production Deployment)

### স্ট্যান্ডার্ড ডেপ্লয়মেন্ট প্রক্রিয়া (Step-by-Step Deploy)

```bash
# ১. রিপোজিটরির সর্বশেষ প্রোডাকশন কোড পুল করুন
cd /home/mahmud-hasan/Foundation\ Project/Event\ management
git fetch origin
git checkout main
git pull origin main

# ২. ডিপেন্ডেন্সি ইনস্টল ও প্রিজমা ক্লায়েন্ট জেনারেট করুন
npm ci
npx prisma7 generate
npm run contract:emit

# ৩. প্রোডাকশন ডাটাবেজ মাইগ্রেশন সম্পন্ন করুন (Zero downtime)
npx prisma7 migrate deploy

# ৪. মনোরিপো প্যাকেজসমূহ প্রোডাকশনের জন্য বিল্ড করুন
npm run build

# ৫. সার্ভিসসমূহ রিস্টার্ট করুন (PM2 অথবা Systemd)
pm2 restart assunnah-api
pm2 restart assunnah-worker
pm2 restart assunnah-web

# ৬. হেলথচেক নিশ্চিত করুন
curl -f http://localhost:3001/api/v1/health || exit 1
curl -f http://localhost:3000/api/health || exit 1
```

---

## ৩. প্রোডাকশন রোলব্যাক নির্দেশিকা (Rollback Procedures)

যদি কোনো ডেপ্লয়মেন্টের পর অপ্রত্যাশিত ত্রুটি দেখা দেয়, তবে তাৎক্ষণিকভাবে নিম্নের জিরো-ডেটা-লস রোলব্যাক অনুসরণ করুন:

```bash
# ১. পূর্ববর্তী স্থিতিশীল কমিটে কোড রিভার্ট করুন
git log --oneline -n 5
git checkout <LAST_STABLE_COMMIT_HASH>

# ২. প্রিজমা ক্লায়েন্ট পুনরায় জেনারেট ও বিল্ড করুন
npx prisma7 generate
npm run build

# ৩. অ্যাপ পুনরায় চালু করুন
pm2 restart all

# ৪. প্রোডাকশন ডেটা কাটওভার রোলব্যাক (যদি ডেটা ইমপোর্টে সমস্যা হয়):
npx ts-node scripts/prepare-production-data.ts --rollback batch-20261123-01
```

> [!CAUTION]
> ডাটাবেজের স্কিমা ড্রপ বা ডেস্ট্রাক্টিভ মাইগ্রেশন রিভার্ট করার পূর্বে সর্বদা অন-কল লিডের লিখিত অনুমতি নিন।

---

## ৪. ব্যাকআপ ও রিস্টোর টেস্ট ড্রিল (Backup & Restore Verification)

প্ল্যাটফর্মে অটোমেটেড ২৫৬-বিট এইএস এনক্রিপ্টেড ডাটাবেজ ব্যাকআপ ব্যবস্থা সংযুক্ত রয়েছে:

### ক) তাৎক্ষণিক এনক্রিপ্টেড ব্যাকআপ তৈরি

```bash
# এনক্রিপ্টেড ব্যাকআপ এক্সিকিউট করুন (scripts/backup-encrypted-db.sh)
./scripts/backup-encrypted-db.sh

# আউটপুট ব্যাকআপ ফাইলটি নির্ধারিত ব্যাকআপ ডিরেক্টরিতে তৈরি হবে:
# /var/backups/assunnah/backup-YYYY-MM-DD_HHMMSS.sql.gz.enc
```

### খ) রিস্টোর টেস্ট ড্রিল (আইসোলেটেড স্টেজিং ডাটাবেজে)

মাসে অন্তত একবার ব্যাকআপ থেকে ডেটা রিস্টোর প্রক্রিয়া পরীক্ষা করা বাধ্যতামূলক:

```bash
# ১. ব্যাকআপ ফাইল ডিক্রিপ্ট করুন
openssl enc -d -aes-256-cbc -pbkdf2 \
  -in /var/backups/assunnah/backup-2026-11-23.sql.gz.enc \
  -out /tmp/restore_drill.sql.gz \
  -pass file:/etc/assunnah/backup_secret.key

# ২. আনজিপ করুন
gunzip /tmp/restore_drill.sql.gz

# ৩. টেস্ট ডাটাবেজে রিস্টোর করুন
createdb assunnah_restore_test
psql -d assunnah_restore_test -f /tmp/restore_drill.sql

# ৪. ডেটা অখণ্ডতা যাচাই করুন
psql -d assunnah_restore_test -c "SELECT count(*) FROM \"Profile\";"
psql -d assunnah_restore_test -c "SELECT count(*) FROM \"PointLedger\";"

# ৫. টেস্ট ডাটাবেজ মুছে ফেলুন
dropdb assunnah_restore_test
rm /tmp/restore_drill.sql
```

---

## ৫. মনিটরিং, মেট্রিক্স ও অ্যালার্টিং (Monitoring & Alerts)

| মেট্রিক (Metric)                | নিরাপদ সীমা (Normal) | সতর্কতা সীমা (Warning) | চরম সীমা (Critical Alert) |
| :----------------------------- | :------------------: | :-------------------: | :-----------------------: |
| **API Response Time (TTFB)**   |     < ১৫০ মি.সে.     |     > ৪০০ মি.সে.      |       > ১০০০ মি.সে.       |
| **PostgreSQL Connection Pool** |     < ৪০% ব্যবহার     |     > ৭০% ব্যবহার      |       > ৯০% ব্যবহার        |
| **Redis RAM Usage**            |    < ৫০০ মেগাবাইট    |    > ১.৫ গিগাবাইট     |      > ২.৫ গিগাবাইট       |
| **BullMQ Failed Jobs**         |          ০           |     > ৫টি / মিনিট     |      > ২৫টি / মিনিট       |
| **HTTP 5xx Error Rate**        |        < ০.১%        |        > ১.০%         |          > ৫.০%           |

- **অ্যালার্ট চ্যানেল:** PagerDuty & Telegram/Slack Security Channel
- **লগিং লোকেশন:** Pino HTTP Logs `/var/log/assunnah/api.log` & Docker logs.

---

## ৬. অন-কল ইঞ্জিনিয়ারের চেকলিস্ট (On-Call Checklist)

### দৈনিক সকাল ৯:০০ টার রুটিন চেকলিস্ট

- [ ] Redis সার্ভার এবং মেমরি কনজাম্পশন পরীক্ষা করুন (`redis-cli info memory`).
- [ ] মঙ্গলবার সকালের খুতবা রিমাইন্ডার সঠিকভাবে কিউতে ঢুকেছে কিনা যাচাই (`bull:bullmq-automation:wait`).
- [ ] এসএমএস ব্যালেন্স এবং SSL Wireless গেটওয়ে স্ট্যাটাস চেক।
- [ ] ডাটাবেজ ডিস্ক স্পেস পরীক্ষা করুন (`df -h`).

### সাপ্তাহিক রক্ষণাবেক্ষণ চেকলিস্ট (শুক্রবার রাত ১২:০০)

- [ ] সাপ্তাহিক স্বয়ংক্রিয় ব্যাকআপ ফাইলের সাইজ ও ইন্টিগ্রিটি চেক।
- [ ] BullMQ কমপ্লিটেড জবস ক্যাশ ক্লিয়ার করা (`CLEAN COMPLETED`).
- [ ] অডিট লগের অস্বাভাবিক কোনো আইপি বা ব্রুটফোর্স এটেম্পট পরীক্ষা।

---

## ৭. আপদকালীন প্লেবুক (Incident Response Playbooks)

---

### প্লেবুক ১: এসএমএস গেটওয়ে বিভ্রাট (SMS Provider Outage)

**পরিস্থিতি:** SSL Wireless গেটওয়ে ডাউন, রেসপন্স টাইমআউট (504 Gateway Timeout), অথবা এসএমএস ডেলিভারি ফেইল হচ্ছে।

```mermaid
flowchart TD
    A[এসএমএস ফেইল অ্যালার্ট] --> B[SSL Wireless স্ট্যাটাস ও নেটওয়ার্ক টেস্ট]
    B -->|গেটওয়ে অফলাইন| C[মক মোড ফলব্যাক সক্রিয় করুন]
    C --> D[BullMQ কিউ ব্যাকঅফ বৃদ্ধি করুন: 15 মিনিট]
    D --> E[জরুরি নয় এমন রুটিন ক্যাম্পেইন সাময়িক স্থগিত]
    E --> F[SSL Wireless সাপোর্ট টিমে যোগাযোগ]
    F -->|সার্ভিস রিস্টোরড| G[মক মোড বন্ধ ও কিউ ড্রেন শুরু]
```

#### সুনির্দিষ্ট নির্দেশিকা:

1. `.env` ফাইলে মক মোড চালু করুন যাতে ব্যাকএন্ড জব ক্র্যাশ না করে:
   ```bash
   # /etc/assunnah/api.env
   SSL_WIRELESS_MOCK_MODE=true
   ```
2. API রিলোড করুন: `pm2 reload assunnah-api assunnah-worker`।
3. কিউতে জমে থাকা মেসেজগুলো যাতে ড্রপ না হয় তা নিশ্চিত করতে রিট্রাই স্ট্র্যাটেজি পরীক্ষা করুন:
   ```typescript
   // worker.ts এ স্বয়ংক্রিয় ব্যাকঅফ সক্রিয় থাকবে:
   attempts: 5,
   backoff: { type: 'exponential', delay: 60000 }
   ```
4. সার্ভিস স্বাভাবিক হলে `SSL_WIRELESS_MOCK_MODE=false` করে কিউ ড্রেন করুন।

---

### প্লেবুক ২: ব্যাকগ্রাউন্ড কিউ আটকে যাওয়া (Queue Stuck / BullMQ Stall)

**পরিস্থিতি:** শিডিউল করা অটোমেশন রান হচ্ছে না, Redis এ প্রচুর আনপ্রসেসড জব জমে আছে অথবা মেমরি লিমিট অতিক্রম করেছে।

#### সুনির্দিষ্ট নির্দেশিকা:

1. রেডিমেড ডায়াগনস্টিক চালান:
   ```bash
   redis-cli llen "bull:bullmq-automation:wait"
   redis-cli llen "bull:bullmq-automation:active"
   ```
2. যদি কোনো জব অনেকক্ষণ ধরে `active` অবস্থায় আটকে থাকে (Worker Deadlock):
   ```bash
   # Worker প্রসেস রিস্টার্ট করুন
   pm2 restart assunnah-worker
   ```
3. অতিরিক্ত মেমরি মুক্ত করতে ব্যর্থ ও বাতিল জবগুলো ড্রেন করুন:
   ```bash
   node -e "
   const { Queue } = require('bullmq');
   const q = new Queue('bullmq-automation', { connection: { host: '127.0.0.1', port: 6379 } });
   q.clean(5000, 1000, 'failed').then(() => { console.log('Cleaned stuck jobs'); process.exit(0); });
   "
   ```
4. লগ বিশ্লেষণ করুন: `tail -n 100 /var/log/assunnah/worker.log`।

---

### প্লেবুক ৩: ভুল এলাকায় বা অনিচ্ছাকৃত বার্তা প্রেরণ (Accidental Wrong Message Sent)

**পরিস্থিতি:** কোনো সমন্বয়ক ভুলবশত অন্য কোনো জেলার ইমামদের কাছে কোনো সফর বা হালকাহর বার্তা পাঠিয়ে দিয়েছেন এবং কিউতে কিছু বার্তা এখনও পেন্ডিং আছে।

#### সুনির্দিষ্ট নির্দেশিকা (তাত্ক্ষণিক ইমার্জেন্সি স্টপ):

1. **অবিলম্বে কিউ পজ করুন:**
   ```bash
   node -e "
   const { Queue } = require('bullmq');
   const q = new Queue('bullmq-automation', { connection: { host: '127.0.0.1', port: 6379 } });
   q.pause().then(() => { console.log('EMERGENCY: Queue PAUSED'); process.exit(0); });
   "
   ```
2. **অডিট লগ থেকে ক্ষতিগ্রস্ত ইমামদের তালিকা বের করুন:**
   ```sql
   SELECT r.id, p.name, p.mobile, r."sentAt"
   FROM "BroadcastRecipient" r
   JOIN "Profile" p ON r."profileId" = p.id
   WHERE r."campaignId" = 'ভুল_ক্যাম্পেইন_আইডি' AND r.status = 'SENT';
   ```
3. **সংশোধনমূলক ব্যাখ্যা / দুঃখপ্রকাশ এসএমএস পাঠান:**
   প্রশাসনিক অনুমোদন নিয়ে অবিলম্বে একটি সংক্ষিপ্ত আন্তরিক দুঃখপ্রকাশ বার্তা পাঠান:
   > _"সম্মানিত ইমাম সাহেব, কারিগরি ত্রুটির কারণে পূর্বের বার্তাটি অনিচ্ছাকৃতভাবে পাঠানো হয়েছিল। অনুগ্রহ করে বার্তাটি ক্ষমাসুন্দর দৃষ্টিতে দেখবেন। — আস্-সুন্নাহ ফাউন্ডেশন"_
4. **পেন্ডিং মেসেজ ড্রেন করুন ও কিউ পুনরায় চালু করুন:**
   ```bash
   node -e "
   const { Queue } = require('bullmq');
   const q = new Queue('bullmq-automation', { connection: { host: '127.0.0.1', port: 6379 } });
   q.drain().then(() => q.resume()).then(() => { console.log('Pending wrong jobs drained, queue resumed'); process.exit(0); });
   "
   ```
