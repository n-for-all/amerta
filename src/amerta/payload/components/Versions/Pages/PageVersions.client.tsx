"use client";
import React, { useEffect, useState } from "react";
import { Button, toast, useModal, ConfirmationModal, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { getAdminRelativeURL } from "@/amerta/utilities/getAdminURL";

/** "5 minutes ago", "yesterday"…, in the admin language (Western digits in Arabic) */
const formatRelativeTime = (date: Date, language: string) => {
  const locale = language === "ar" ? "ar-u-nu-latn" : language;
  const diffInMs = date.getTime() - Date.now();
  const diffInMinutes = Math.round(diffInMs / (1000 * 60));
  const diffInHours = Math.round(diffInMs / (1000 * 60 * 60));
  const diffInDays = Math.round(diffInMs / (1000 * 60 * 60 * 24));
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  if (diffInMinutes > -60) return relative.format(diffInMinutes, "minute");
  if (diffInHours > -24) return relative.format(diffInHours, "hour");
  if (diffInDays > -7) return relative.format(diffInDays, "day");

  return date.toLocaleDateString(locale);
};

interface Page {
  id: string;
  title: string;
  slug: string;
  updatedAt: string;
  _status?: string;
}

const ClientPageVersions = () => {
  const [pages, setPages] = useState<{
    [key: string]: {
      id: string;
      parent: string;
      version: Page;
      createdAt: string;
      updatedAt: string;
      latest?: boolean;
      autosave?: boolean;
    }[];
  }>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [, setRestoringVersions] = useState<Set<string>>(new Set());
  const [deletingVersions, setDeletingVersions] = useState<Set<string>>(new Set());
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ versionId: string; pageId: string } | null>(null);

  const apiURL = getServerSideURL();
  const [pagination, setPagination] = useState<{
    totalDocs: number;
    limit: number;
    totalPages: number;
    page: number;
    pagingCounter: number;
    hasPrevPage: boolean;
    hasNextPage: boolean;
    prevPage: string | number | null;
    nextPage: string | number | null;
  }>({
    totalDocs: 0,
    limit: 0,
    totalPages: 0,
    page: 0,
    pagingCounter: 0,
    hasPrevPage: false,
    hasNextPage: false,
    prevPage: null,
    nextPage: null,
  });

  const { openModal } = useModal();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    const fetchPagesWithVersions = async () => {
      setLoading(true);
      try {
        // First, get all pages
        const pagesResponse = await fetch(`${apiURL}/api/pages/versions?limit=1000&sort=-updatedAt`, {
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (!pagesResponse.ok) {
          throw new Error(`Failed to fetch pages: ${pagesResponse.statusText}`);
        }

        const pagesData = await pagesResponse.json();
        const pagesGroup: {
          [key: string]: {
            id: string;
            parent: string;
            version: Page;
            createdAt: string;
            updatedAt: string;
            latest?: boolean;
            autosave?: boolean;
          }[];
        } = {};
        (pagesData.docs || []).forEach((page) => {
          if (!pagesGroup[page.parent]) {
            pagesGroup[page.parent] = [];
          }
          pagesGroup[page.parent]!.push(page);
        });

        setPages(pagesGroup);
        setPagination({
          totalDocs: pagesData.totalDocs,
          limit: pagesData.limit,
          totalPages: pagesData.totalPages,
          page: pagesData.page,
          pagingCounter: pagesData.pagingCounter,
          hasPrevPage: pagesData.hasPrevPage,
          hasNextPage: pagesData.hasNextPage,
          prevPage: pagesData.prevPage,
          nextPage: pagesData.nextPage,
        });
      } catch (error) {
        console.error("Error fetching pages with versions:", error);
        if (toast?.error) {
          toast.error(t(adminKey("versions_loadFailed")));
        }
      } finally {
        setLoading(false);
      }
    };

    fetchPagesWithVersions();
  }, [apiURL]);

  const handleRestore = async () => {
    if (!pendingRestore) return;

    const { versionId } = pendingRestore;

    setPendingRestore(null);
    setRestoringVersions((prev) => new Set([...prev, versionId]));

    try {
      // Use the Payload API to restore version
      const restoreResponse = await fetch(`${apiURL}/api/pages/versions/${versionId}`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (restoreResponse.ok) {
        if (toast?.success) {
          toast.success(t(adminKey("versions_restored")));
        }

        // Refresh the data
        window.location.reload();
      } else {
        const errorData = await restoreResponse.json().catch(() => ({}));
        const errorMessage = errorData.message || restoreResponse.statusText || t(adminKey("versions_unknownError"));

        if (toast?.error) {
          toast.error(t(adminKey("versions_restoreFailed"), { error: errorMessage }));
        }
      }
    } catch (error) {
      console.error("Error restoring page version:", error);
      if (toast?.error) {
        toast.error(t(adminKey("versions_restoreUnexpected")));
      }
    } finally {
      setRestoringVersions((prev) => {
        const newSet = new Set(prev);
        newSet.delete(versionId);
        return newSet;
      });
    }
  };

  const confirmDelete = (index: string) => {
    setPendingDeleteIndex(index);
    openModal("delete-versions");
  };

  const handleDelete = async () => {
    if (!pendingDeleteIndex) return;

    const index = pendingDeleteIndex;

    setPendingDeleteIndex(null);
    setDeletingVersions((prev) => new Set([...prev, index]));

    try {
      // Use the Payload API to delete version
      // Loop through all versions for this page and delete them
      const allVersions = pages[index] || [];
      let deletedCount = 0;

      for (const version of allVersions) {
        try {
          const deleteResponse = await fetch(`${apiURL}/api/pages/versions/${version.id}`, {
            method: "DELETE",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
            },
          });

          if (deleteResponse.ok) {
            deletedCount++;
          } else {
            const errorData = await deleteResponse.json().catch(() => ({}));
            const errorMessage = errorData.message || deleteResponse.statusText || "Unknown error";
            console.error(`Failed to delete version ${version.id}:`, errorMessage);
          }
        } catch (error) {
          console.error(`Error deleting version ${version.id}:`, error);
        }
      }

      if (deletedCount > 0) {
        if (toast?.success) {
          toast.success(t(adminKey("versions_deleted"), { total: deletedCount }));
        }

        // Remove the page entry from state since all versions are deleted
        setPages((prevPages) => {
          const newPages = { ...prevPages };
          delete newPages[index];
          return newPages;
        });

        // Update pagination count
        setPagination((prev) => ({
          ...prev,
          totalDocs: prev.totalDocs - deletedCount,
        }));
      } else {
        if (toast?.error) {
          toast.error(t(adminKey("versions_deleteFailed")));
        }
      }
    } catch {
      if (toast?.error) {
        toast.error(t(adminKey("versions_deleteUnexpected")));
      }
    } finally {
      setDeletingVersions((prev) => {
        const newSet = new Set(prev);
        newSet.delete(index);
        return newSet;
      });
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "1rem" }}>
        <p>{t(adminKey("versions_loading"))}</p>
      </div>
    );
  }

  if (Object.keys(pages).length === 0) {
    return (
      <div style={{ padding: "1rem" }}>
        <p>{t(adminKey("versions_none"))}</p>
      </div>
    );
  }

  const total = pagination.totalDocs;

  return (
    <div style={{ padding: "1rem 0" }}>
      <div style={{ marginBottom: "1rem" }}>
        <h3>{t(adminKey("versions_title"))}</h3>
        <p>{t(adminKey("versions_summary"), { pages: Object.keys(pages).length, versions: total })}</p>
      </div>

      <div className="table">
        <table>
          <thead>
            <tr>
              <th>
                <div className="select-all select-all__checkbox checkbox-input">
                  <div className="checkbox-input__input">
                    <input type="checkbox" name="select-all" />
                    <span className="checkbox-input__icon check" />
                  </div>
                </div>
              </th>
              <th>{t(adminKey("versions_colPage"))}</th>
              <th>{t(adminKey("versions_colStatus"))}</th>
              <th>{t(adminKey("versions_colVersions"))}</th>
              <th>{t("general:createdAt")}</th>
              <th>{t(adminKey("versions_colLastUpdated"))}</th>
              <th>{t(adminKey("versions_colLatest"))}</th>
              <th>{t(adminKey("versions_colAutosave"))}</th>
              <th>{t(adminKey("versions_colActions"))}</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(pages).map((index) => {
              const page = pages[index]![0]!;
              const latestVersion = pages[index]?.find((v) => v.latest);
              return (
                <React.Fragment key={index}>
                  <tr>
                    <td>
                      <div className="select-row select-row__checkbox checkbox-input">
                        <div className="checkbox-input__input">
                          <input type="checkbox" />
                          <span className="checkbox-input__icon check" />
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>
                        <a href={getAdminRelativeURL(`/collections/pages/${page.parent}`)}>{page.version.title || t(adminKey("versions_untitled"))}</a>
                        <div>/{page.version.slug || ""}</div>
                      </div>
                    </td>
                    <td>{page.version.title || t(adminKey("versions_untitled"))}</td>
                    <td>
                      <span>{pages[index]?.length}</span>
                    </td>
                    <td>
                      <div>{latestVersion ? formatRelativeTime(new Date(latestVersion.createdAt), i18n.language) : "---"}</div>
                    </td>
                    <td>
                      <div>{latestVersion ? formatRelativeTime(new Date(latestVersion.updatedAt), i18n.language) : "---"}</div>
                    </td>
                    <td>
                      <div>{page.latest ? t("general:yes") : t("general:no")}</div>
                    </td>
                    <td>
                      <div>{page.autosave ? t("general:yes") : t("general:no")}</div>
                    </td>
                    <td style={{ minWidth: "250px" }}>
                      <div style={{ display: "flex", gap: "0.5rem", "--base": "1" } as React.CSSProperties}>
                        {/* {latestVersion ? (
                          <Button onClick={() => confirmRestore(latestVersion.id, index)} size="small" buttonStyle="primary" disabled={restoringVersions.has(latestVersion.id)}>
                            {restoringVersions.has(latestVersion.id) ? "Restoring..." : "Restore"}
                          </Button>
                        ) : (
                          "No Latest Version"
                        )} */}
                        <Button onClick={() => confirmDelete(index)} size="small" buttonStyle="error" disabled={deletingVersions.has(index)}>
                          {deletingVersions.has(index) ? t("general:deleting") : t(adminKey("versions_deleteAll"))}
                        </Button>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmationModal modalSlug={"delete-versions"} heading={t(adminKey("versions_deleteAll"))} onConfirm={handleDelete} body={<p>{t(adminKey("versions_deleteConfirm"))}</p>}></ConfirmationModal>
      <ConfirmationModal modalSlug={"restore-versions"} onConfirm={handleRestore} body={<p>{t(adminKey("versions_restoreConfirm"))}</p>} heading={t(adminKey("versions_restoreHeading"))}></ConfirmationModal>
    </div>
  );
};

export { ClientPageVersions };
