"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { getCsrfToken } from "../../../lib/csrf";
import { resolveGalleryImageSrc } from "../../../lib/gallery-image";
import { AdminNavIcon, CloseIcon } from "@/components/admin/AdminIcons";

interface PhotoItem {
  id: string;
  url: string;
  title?: string | null;
}

interface AlbumItem {
  id: string;
  title: string;
  eventId: string | null;
  createdAt: string;
  photos: PhotoItem[];
  event?: {
    id: string;
    title: string;
  } | null;
}

export default function AdminGalleryPage() {
  const t = useTranslations("Admin.gallery");
  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [selectedAlbum, setSelectedAlbum] = useState<AlbumItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  const [albumFormData, setAlbumFormData] = useState({
    title: "",
    eventId: "",
    photoUrls: "",
  });

  const [newPhotosInput, setNewPhotosInput] = useState("");

  const getAuthHeaders = () => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const localToken =
      typeof window !== "undefined"
        ? localStorage.getItem("token") || localStorage.getItem("admin_token")
        : null;
    if (localToken) {
      headers["Authorization"] = `Bearer ${localToken}`;
    }
    const csrf = getCsrfToken();
    if (csrf) {
      headers["x-csrf-token"] = csrf;
    }
    return headers;
  };

  const loadAlbums = async () => {
    try {
      const res = await fetch("/api/admin/gallery/albums?limit=50", {
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        const json = await res.json();
        setAlbums(json.data || []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchAlbums = async () => {
      try {
        const res = await fetch("/api/admin/gallery/albums?limit=50", {
          headers: getAuthHeaders(),
          credentials: "include",
        });
        if (!ignore && res.ok) {
          const json = await res.json();
          setAlbums(json.data || []);
        }
      } catch {
        // ignore
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    };

    fetchAlbums();
    return () => {
      ignore = true;
    };
  }, []);

  const openCreateModal = () => {
    setAlbumFormData({
      title: "",
      eventId: "",
      photoUrls: "",
    });
    setError(null);
    setShowModal(true);
  };

  const openAddPhotoModal = (album: AlbumItem) => {
    setSelectedAlbum(album);
    setNewPhotosInput("");
    setError(null);
    setShowPhotoModal(true);
  };

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!albumFormData.title.trim()) {
      setError("অ্যালবামের নাম আবশ্যক (Title is required)");
      return;
    }

    try {
      const urls = albumFormData.photoUrls
        .split("\n")
        .map((u) => u.trim())
        .filter(Boolean)
        .map((url) => ({ url }));

      const payload = {
        title: albumFormData.title.trim(),
        eventId: albumFormData.eventId.trim() || undefined,
        photos: urls.length > 0 ? urls : undefined,
      };

      const res = await fetch("/api/admin/gallery/albums", {
        method: "POST",
        headers: getAuthHeaders(),
        credentials: "include",
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new Error(
          errJson.message || "অ্যালবাম তৈরি ব্যর্থ হয়েছে (Failed to create album)",
        );
      }

      setShowModal(false);
      loadAlbums();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "একটি ত্রুটি ঘটেছে");
    }
  };

  const handleAddPhotos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAlbum) return;
    setError(null);

    const urls = newPhotosInput
      .split("\n")
      .map((u) => u.trim())
      .filter(Boolean)
      .map((url) => ({ url }));

    if (urls.length === 0) {
      setError("কমপক্ষে একটি ছবির URL লিখুন (Enter at least one photo URL)");
      return;
    }

    try {
      const res = await fetch(
        `/api/admin/gallery/albums/${selectedAlbum.id}/photos`,
        {
          method: "POST",
          headers: getAuthHeaders(),
          credentials: "include",
          body: JSON.stringify({ photos: urls }),
        },
      );

      if (!res.ok) {
        throw new Error("ছবি যুক্ত করা যায়নি (Failed to add photos)");
      }

      setShowPhotoModal(false);
      loadAlbums();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "একটি ত্রুটি ঘটেছে");
    }
  };

  const handleDeleteAlbum = async (id: string) => {
    if (!confirm(t("confirmDelete"))) return;

    try {
      const res = await fetch(`/api/admin/gallery/albums/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        loadAlbums();
      }
    } catch {
      // ignore
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!confirm(t("confirmDeletePhoto"))) return;

    try {
      const res = await fetch(`/api/admin/gallery/photos/${photoId}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
        credentials: "include",
      });
      if (res.ok) {
        loadAlbums();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#0F2920]">{t("title")}</h1>
          <p className="text-xs text-[#3F564C] mt-1">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-sm font-semibold shadow-sm transition flex items-center gap-2 cursor-pointer w-fit"
        >
          {t("addNew")}
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-8 text-center text-[#3F564C]">
          {t("loading")}
        </div>
      ) : albums.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-[#0F2920]/12 p-12 text-center text-[#3F564C]">
          {t("empty")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {albums.map((album) => {
            const coverPhoto =
              album.photos && album.photos.length > 0
                ? resolveGalleryImageSrc(album.photos[0].url)
                : null;
            const showCoverFallback = !coverPhoto || failedImgs[coverPhoto];
            return (
              <div
                key={album.id}
                className="bg-white rounded-2xl border border-[#0F2920]/12 shadow-sm overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-video bg-[#FAF7F1] border-b border-[#0F2920]/10 overflow-hidden relative">
                    {showCoverFallback ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#3F564C]">
                        <AdminNavIcon
                          route="/admin/gallery"
                          className="w-9 h-9 text-[#007A3D]"
                        />
                        <span className="text-xs font-medium">
                          ছবি সংরক্ষিত নেই
                        </span>
                      </div>
                    ) : (
                      <Image
                        src={coverPhoto}
                        alt={album.title}
                        width={600}
                        height={340}
                        sizes="(max-width: 640px) 100vw, 33vw"
                        unoptimized
                        onError={() =>
                          setFailedImgs((prev) => ({
                            ...prev,
                            [coverPhoto]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-2 right-2 bg-[#0E5A38]/85 text-[#FEF08A] text-[10px] font-semibold px-2.5 py-0.5 rounded-full">
                      {album.photos?.length || 0} {t("photoCount")}
                    </div>
                  </div>

                  <div className="p-5">
                    <h3 className="font-bold text-[#0F2920] text-base mb-1">
                      {album.title}
                    </h3>
                    {album.event && (
                      <p className="text-xs text-[#005C2E] font-medium line-clamp-1 mb-2">
                        {t("eventHeader")}: {album.event.title}
                      </p>
                    )}
                    <p className="text-[11px] text-[#3F564C]">
                      {t("dateHeader")}:{" "}
                      {new Date(album.createdAt).toLocaleDateString("bn-BD")}
                    </p>

                    {/* Photo thumbnails preview with delete */}
                    {album.photos && album.photos.length > 0 && (
                      <div className="mt-3 pt-3 border-t border-[#0F2920]/10 flex flex-wrap gap-1.5">
                        {album.photos.slice(0, 6).map((photo) => (
                          <div
                            key={photo.id}
                            className="relative group w-10 h-10 rounded overflow-hidden border border-[#0F2920]/15 bg-[#FAF7F1] flex items-center justify-center"
                          >
                            {failedImgs[photo.url] ? (
                              <AdminNavIcon
                                route="/admin/gallery"
                                className="w-4 h-4 text-[#007A3D]"
                              />
                            ) : (
                              <Image
                                src={resolveGalleryImageSrc(photo.url)}
                                alt=""
                                width={40}
                                height={40}
                                sizes="40px"
                                unoptimized
                                onError={() =>
                                  setFailedImgs((prev) => ({
                                    ...prev,
                                    [photo.url]: true,
                                  }))
                                }
                                className="w-full h-full object-cover"
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeletePhoto(photo.id)}
                              className="absolute inset-0 bg-[#991B1B]/85 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] transition cursor-pointer"
                              title={t("delete")}
                            >
                              <CloseIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="p-4 bg-[#FAF7F1] border-t border-[#0F2920]/10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openAddPhotoModal(album)}
                    className="px-3 py-1.5 bg-[#EBF5EF] hover:bg-[#007A3D]/15 text-[#005C2E] rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    + {t("addPhotos")}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAlbum(album.id)}
                    className="px-3 py-1.5 text-[#991B1B] hover:bg-[#FEF2F2] rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    {t("delete")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Album Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 max-w-lg w-full p-6 sm:p-8">
            <h2 className="text-lg font-bold text-[#0F2920] mb-4">
              {t("addNew")}
            </h2>

            {error && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateAlbum} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  {t("albumTitle")} *
                </label>
                <input
                  type="text"
                  value={albumFormData.title}
                  onChange={(e) =>
                    setAlbumFormData({
                      ...albumFormData,
                      title: e.target.value,
                    })
                  }
                  placeholder="উদাঃ জাতীয় হিফজ প্রতিযোগিতা ২০২৬"
                  className="w-full px-3 py-2 border border-[#0F2920]/20 text-[#0F2920] rounded-lg text-sm focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  {t("eventId")}
                </label>
                <input
                  type="text"
                  value={albumFormData.eventId}
                  onChange={(e) =>
                    setAlbumFormData({
                      ...albumFormData,
                      eventId: e.target.value,
                    })
                  }
                  placeholder="ইভেন্টের আইডি লিখুন (যদি থাকে)"
                  className="w-full px-3 py-2 border border-[#0F2920]/20 text-[#0F2920] rounded-lg text-sm focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  {t("photoUrls")}
                </label>
                <textarea
                  rows={4}
                  value={albumFormData.photoUrls}
                  onChange={(e) =>
                    setAlbumFormData({
                      ...albumFormData,
                      photoUrls: e.target.value,
                    })
                  }
                  placeholder="https://example.com/photo1.jpg&#10;https://example.com/photo2.jpg"
                  className="w-full px-3 py-2 border border-[#0F2920]/20 text-[#0F2920] rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#0F2920]/10">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-[#0F2920]/15 rounded-lg text-xs font-medium text-[#0F2920] hover:bg-[#FAF7F1] transition cursor-pointer"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  {t("save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Photos Modal */}
      {showPhotoModal && selectedAlbum && (
        <div className="fixed inset-0 z-50 bg-[#0F2920]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-[#0F2920]/15 max-w-lg w-full p-6 sm:p-8">
            <h2 className="text-lg font-bold text-[#0F2920] mb-1">
              {t("addPhotosTitle")}
            </h2>
            <p className="text-xs text-[#3F564C] mb-4">{selectedAlbum.title}</p>

            {error && (
              <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs rounded-lg mb-4">
                {error}
              </div>
            )}

            <form onSubmit={handleAddPhotos} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F2920] mb-1">
                  {t("photoUrls")}
                </label>
                <textarea
                  rows={5}
                  value={newPhotosInput}
                  onChange={(e) => setNewPhotosInput(e.target.value)}
                  placeholder="https://example.com/newphoto1.jpg&#10;https://example.com/newphoto2.jpg"
                  className="w-full px-3 py-2 border border-[#0F2920]/20 text-[#0F2920] rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#007A3D] focus:outline-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#0F2920]/10">
                <button
                  type="button"
                  onClick={() => setShowPhotoModal(false)}
                  className="px-4 py-2 border border-[#0F2920]/15 rounded-lg text-xs font-medium text-[#0F2920] hover:bg-[#FAF7F1] transition cursor-pointer"
                >
                  {t("cancel")}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#007A3D] hover:bg-[#005C2E] text-white rounded-lg text-xs font-semibold shadow-sm transition cursor-pointer"
                >
                  {t("save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
