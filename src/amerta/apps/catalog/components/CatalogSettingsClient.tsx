"use client";

import React, { useEffect, useState } from "react";
import { Gutter, toast, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import { CatalogSettings, DEFAULT_CATALOG_SETTINGS } from "../settings";
import "./index.scss";

const CopyRow = ({ label, help, value }: { label: string; help: string; value: string }) => {
  const { t } = useTranslation();
  return (
  <div className="catalog-settings__field">
    <label className="catalog-settings__label">{label}</label>
    <div className="catalog-settings__copy">
      <input className="catalog-settings__input" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="catalog-settings__button catalog-settings__button--secondary"
        onClick={() => navigator.clipboard.writeText(value).then(() => toast.success(t(adminKey("catalog_linkCopied"))), () => toast.error(t(adminKey("catalog_copyFailed"))))}
      >
        {t(adminKey("catalog_copy"))}
      </button>
    </div>
    <p className="catalog-settings__help">{help}</p>
  </div>
  );
};

const ProductPicker = ({ selected, onChange }: { selected: string[]; onChange: (ids: string[]) => void }) => {
  const { t } = useTranslation();
  const [products, setProducts] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    fetch("/api/products?limit=1000&depth=0&sort=title&select[title]=true&where[_status][equals]=published", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => setProducts((data.docs || []).map((doc: any) => ({ id: String(doc.id), title: doc.title || doc.id }))))
      .catch(() => toast.error(t(adminKey("catalog_productsLoadFailed"))))
      .finally(() => setLoading(false));
  }, []);

  const visible = products.filter((product) => product.title.toLowerCase().includes(filter.trim().toLowerCase()));
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  if (loading) return <p className="catalog-settings__help">{t(adminKey("catalog_loadingProducts"))}</p>;

  return (
    <div className="catalog-settings__picker">
      <div className="catalog-settings__copy">
        <input className="catalog-settings__input" placeholder={t(adminKey("catalog_searchProducts"))} aria-label={t(adminKey("catalog_searchProducts"))} value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button type="button" className="catalog-settings__button catalog-settings__button--secondary" onClick={() => onChange(Array.from(new Set([...selected, ...visible.map((p) => p.id)])))}>
          {t(adminKey("catalog_selectShown"))}
        </button>
        <button type="button" className="catalog-settings__button catalog-settings__button--secondary" onClick={() => onChange([])}>
          {t(adminKey("catalog_clear"))}
        </button>
      </div>
      <p className="catalog-settings__help">
        {t(adminKey("catalog_selectedCount"), { selected: selected.length, total: products.length })}
      </p>
      <ul className="catalog-settings__list">
        {visible.map((product) => (
          <li key={product.id}>
            <label>
              <input type="checkbox" checked={selected.includes(product.id)} onChange={() => toggle(product.id)} />
              <span>{product.title}</span>
            </label>
          </li>
        ))}
        {visible.length === 0 && <li className="catalog-settings__help">{t(adminKey("catalog_noMatch"))}</li>}
      </ul>
    </div>
  );
};

export const CatalogSettingsClient: React.FC<{ siteUrl: string }> = ({ siteUrl }) => {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<CatalogSettings>(DEFAULT_CATALOG_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetch("/api/catalog/settings", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data && !data.error && !data.message) setSettings({ ...DEFAULT_CATALOG_SETTINGS, ...data });
      })
      .catch(() => toast.error(t(adminKey("catalog_loadFailed"))))
      .finally(() => setLoading(false));
  }, []);

  const set = <K extends keyof CatalogSettings>(key: K, value: CatalogSettings[K]) => setSettings((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (settings.orderOnWhatsapp && !settings.whatsappNumber.replace(/\D/g, "")) {
      toast.error(t(adminKey("catalog_needWhatsapp")));
      return;
    }
    if (settings.productMode === "selected" && settings.productIds.length === 0) {
      toast.error(t(adminKey("catalog_needProduct")));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/catalog/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || data.message || t(adminKey("catalog_saveFailed")));
      setSettings({ ...DEFAULT_CATALOG_SETTINGS, ...data.settings });
      toast.success(t(adminKey("catalog_saved")));
    } catch (err: any) {
      toast.error(err.message || t(adminKey("catalog_saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const uploadCover = async (file: File | undefined, input: HTMLInputElement) => {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("_payload", JSON.stringify({ alt: t(adminKey("catalog_coverAlt")) }));
      const res = await fetch("/api/media", { method: "POST", credentials: "include", body: form });
      const data = await res.json();
      const url = data?.doc?.url;
      if (!res.ok || !url) throw new Error(data?.errors?.[0]?.message || t(adminKey("catalog_uploadFailed")));
      set("coverImage", url);
      toast.success(t(adminKey("catalog_uploaded")));
    } catch (err: any) {
      toast.error(err.message || t(adminKey("catalog_uploadFailed")));
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const base = siteUrl || (typeof window !== "undefined" ? window.location.origin : "");

  return (
    <Gutter>
      <div className="catalog-settings">
        <h1 className="catalog-settings__title">{t(adminKey("catalog_title"))}</h1>
        <p className="catalog-settings__subtitle">{t(adminKey("catalog_subtitle"))}</p>

        {loading ? (
          <p>{t(adminKey("catalog_loading"))}</p>
        ) : (
          <>
            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_yourLinks"))}</h2>
              <CopyRow label={t(adminKey("catalog_pageLink"))} value={`${base}/catalog`} help={t(adminKey("catalog_pageLinkHelp"))} />
              {settings.feedEnabled && <CopyRow label={t(adminKey("catalog_feed"))} value={`${base}/api/catalog/feed.xml`} help={t(adminKey("catalog_feedHelp"))} />}
            </section>

            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_howOrder"))}</h2>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.buyOnWebsite} onChange={(e) => set("buyOnWebsite", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_orderWebsite"))}</strong>
                  <em>{t(adminKey("catalog_orderWebsiteHelp"))}</em>
                </span>
              </label>
              {settings.buyOnWebsite && (
                <div className="catalog-settings__options" role="radiogroup" aria-label={t(adminKey("catalog_websiteButton"))}>
                  <label className="catalog-settings__check">
                    <input type="radio" name="catalog-order-mode" checked={settings.orderMode === "buy_now"} onChange={() => set("orderMode", "buy_now")} />
                    <span>
                      <strong>{t(adminKey("catalog_buyNow"))}</strong>
                      <em>{t(adminKey("catalog_buyNowHelp"))}</em>
                    </span>
                  </label>
                  <label className="catalog-settings__check">
                    <input type="radio" name="catalog-order-mode" checked={settings.orderMode === "add_to_cart"} onChange={() => set("orderMode", "add_to_cart")} />
                    <span>
                      <strong>{t(adminKey("catalog_addToCart"))}</strong>
                      <em>{t(adminKey("catalog_addToCartHelp"))}</em>
                    </span>
                  </label>
                </div>
              )}
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.orderOnWhatsapp} onChange={(e) => set("orderOnWhatsapp", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_orderWhatsapp"))}</strong>
                  <em>{t(adminKey("catalog_orderWhatsappHelp"))}</em>
                </span>
              </label>
              {settings.orderOnWhatsapp && (
                <>
                  <div className="catalog-settings__field">
                    <label className="catalog-settings__label" htmlFor="catalog-whatsapp-number">
                      {t(adminKey("catalog_whatsappNumber"))}
                    </label>
                    <input id="catalog-whatsapp-number" className="catalog-settings__input" inputMode="tel" placeholder="971501234567" value={settings.whatsappNumber} onChange={(e) => set("whatsappNumber", e.target.value)} />
                    <p className="catalog-settings__help">{t(adminKey("catalog_whatsappNumberHelp"))}</p>
                  </div>
                  <div className="catalog-settings__field">
                    <label className="catalog-settings__label" htmlFor="catalog-whatsapp-message">
                      {t(adminKey("catalog_firstLine"))}
                    </label>
                    <input id="catalog-whatsapp-message" className="catalog-settings__input" value={settings.whatsappMessage} onChange={(e) => set("whatsappMessage", e.target.value)} />
                  </div>
                </>
              )}
            </section>

            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_products"))}</h2>
              <label className="catalog-settings__check">
                <input type="radio" name="catalog-product-mode" checked={settings.productMode === "all"} onChange={() => set("productMode", "all")} />
                <span>
                  <strong>{t(adminKey("catalog_allProducts"))}</strong>
                  <em>{t(adminKey("catalog_allProductsHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="radio" name="catalog-product-mode" checked={settings.productMode === "selected"} onChange={() => set("productMode", "selected")} />
                <span>
                  <strong>{t(adminKey("catalog_chosenProducts"))}</strong>
                  <em>{t(adminKey("catalog_chosenProductsHelp"))}</em>
                </span>
              </label>
              {settings.productMode === "selected" && <ProductPicker selected={settings.productIds} onChange={(ids) => set("productIds", ids)} />}
            </section>

            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_pageLink"))}</h2>
              <div className="catalog-settings__field">
                <label className="catalog-settings__label" htmlFor="catalog-heading">
                  {t(adminKey("catalog_heading"))}
                </label>
                <input id="catalog-heading" className="catalog-settings__input" placeholder={t(adminKey("catalog_headingPlaceholder"))} value={settings.heading} onChange={(e) => set("heading", e.target.value)} />
              </div>
              <div className="catalog-settings__field">
                <label className="catalog-settings__label" htmlFor="catalog-intro">
                  {t(adminKey("catalog_intro"))}
                </label>
                <input id="catalog-intro" className="catalog-settings__input" value={settings.intro} onChange={(e) => set("intro", e.target.value)} />
              </div>
              <div className="catalog-settings__field">
                <label className="catalog-settings__label" htmlFor="catalog-cover">
                  {t(adminKey("catalog_cover"))}
                </label>
                {settings.coverImage && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="catalog-settings__cover" src={settings.coverImage} alt={t(adminKey("catalog_currentCover"))} />
                )}
                <div className="catalog-settings__copy">
                  <input id="catalog-cover" type="file" accept="image/*" className="catalog-settings__input" disabled={uploading} onChange={(e) => uploadCover(e.target.files?.[0], e.currentTarget)} />
                  {settings.coverImage && (
                    <button type="button" className="catalog-settings__button catalog-settings__button--secondary" onClick={() => set("coverImage", "")}>
                      {t(adminKey("catalog_remove"))}
                    </button>
                  )}
                </div>
                <p className="catalog-settings__help">{uploading ? t(adminKey("catalog_uploading")) : t(adminKey("catalog_coverHelp"))}</p>
              </div>
            </section>

            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_look"))}</h2>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.darkMode} onChange={(e) => set("darkMode", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_dark"))}</strong>
                  <em>{t(adminKey("catalog_darkHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.showAccount} onChange={(e) => set("showAccount", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_showAccount"))}</strong>
                  <em>{t(adminKey("catalog_showAccountHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.showCurrency} onChange={(e) => set("showCurrency", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_showCurrency"))}</strong>
                  <em>{t(adminKey("catalog_showCurrencyHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.showLanguage} onChange={(e) => set("showLanguage", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_showLanguage"))}</strong>
                  <em>{t(adminKey("catalog_showLanguageHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.showSearch} onChange={(e) => set("showSearch", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_showSearch"))}</strong>
                  <em>{t(adminKey("catalog_showSearchHelp"))}</em>
                </span>
              </label>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.showWishlist} onChange={(e) => set("showWishlist", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_showWishlist"))}</strong>
                  <em>{t(adminKey("catalog_showWishlistHelp"))}</em>
                </span>
              </label>
              <p className="catalog-settings__help">{t(adminKey("catalog_cartAlways"))}</p>
            </section>

            <section className="catalog-settings__section">
              <h2 className="catalog-settings__heading">{t(adminKey("catalog_feed"))}</h2>
              <label className="catalog-settings__check">
                <input type="checkbox" checked={settings.feedEnabled} onChange={(e) => set("feedEnabled", e.target.checked)} />
                <span>
                  <strong>{t(adminKey("catalog_publishFeed"))}</strong>
                  <em>{t(adminKey("catalog_publishFeedHelp"))}</em>
                </span>
              </label>
            </section>

            <button type="button" className="catalog-settings__button" onClick={save} disabled={saving}>
              {saving ? t(adminKey("catalog_saving")) : t(adminKey("catalog_save"))}
            </button>
          </>
        )}
      </div>
    </Gutter>
  );
};
