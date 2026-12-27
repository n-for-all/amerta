"use client";

import React, { useState, useEffect } from "react";
import { Gutter, toast, Button, TextInput, TextareaInput, SelectInput, useTranslation } from "@payloadcms/ui";
import { adminKey } from "@/amerta/i18n/admin";
import './index.scss';

export const SettingsClient = () => {
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState(1);
  const [merchantId, setMerchantId] = useState("");
  const [serviceAccountJson, setServiceAccountJson] = useState("");
  // A saved key is never put back on the screen: the field stays empty, and saving without a new key keeps it
  const [keySaved, setKeySaved] = useState(false);
  const [dataSourceId, setDataSourceId] = useState("");
  const [salesChannelId, setSalesChannelId] = useState("");
  const [targetCountryId, setTargetCountryId] = useState("");
  const [availableChannels, setAvailableChannels] = useState<any[]>([]);
  const [availableCountries, setAvailableCountries] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [developerEmail, setDeveloperEmail] = useState("");
  const [registerMerchantId, setRegisterMerchantId] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  // Fetch initial data from the Apps global
  useEffect(() => {
    const fetchGlobal = async () => {
      try {
        const res = await fetch("/api/globals/apps");
        if (res.ok) {
          const data = await res.json();
          const googleSettings = data.appSettings?.["google-merchant"];
          if (googleSettings) {
            setMerchantId(googleSettings.merchantId || "");
            setKeySaved(Boolean(googleSettings.serviceAccountJson));
            setDataSourceId(googleSettings.dataSourceId || "");
            setSalesChannelId(googleSettings.salesChannelId || "");
            setTargetCountryId(googleSettings.targetCountryId || "");
            
            // If they already have credentials, they can start at step 2 or 3
            if (googleSettings.merchantId && googleSettings.serviceAccountJson) {
              if (googleSettings.dataSourceId) {
                setCurrentStep(3);
              } else {
                setCurrentStep(2);
              }
            }
          }
        }
      } catch (err) {
        console.error("Failed to fetch Apps global", err);
      } finally {
        setIsInitializing(false);
      }
    };
    const fetchChannels = async () => {
      try {
        const res = await fetch("/api/sales-channel?limit=100");
        if (res.ok) {
          const data = await res.json();
          setAvailableChannels(data.docs.map((sc: any) => ({ label: sc.name, value: sc.id })));
        }
      } catch (err) {
        console.error("Failed to fetch sales channels", err);
      }
    }
    const fetchCountries = async () => {
      try {
        const res = await fetch("/api/country?where[active][equals]=1&limit=100");
        if (res.ok) {
          const data = await res.json();
          setAvailableCountries(data.docs.map((c: any) => ({ label: c.display_name || c.name, value: c.id })));
        }
      } catch (err) {
        console.error("Failed to fetch countries", err);
      }
    };
    fetchChannels();
    fetchCountries();
    fetchGlobal();
  }, []);

  const handleSave = async (showToast = true, overrideData: any = {}) => {
    setSaving(true);
    try {
      const res = await fetch("/api/globals/apps");
      const currentGlobal = await res.json();
      const currentSettings = currentGlobal.appSettings || {};
 
      const newSettings = {
        ...currentSettings,
        "google-merchant": {
          merchantId,
          serviceAccountJson: serviceAccountJson || (keySaved ? "[hidden]" : ""),
          dataSourceId,
          salesChannelId,
          targetCountryId,
          ...overrideData,
        },
      };

      const saveRes = await fetch("/api/globals/apps", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          appSettings: newSettings,
        }),
      });

      if (!saveRes.ok) throw new Error(t(adminKey("gmc_saveFailed")));
      
      if (serviceAccountJson) {
        setKeySaved(true);
        setServiceAccountJson("");
      }
      if (showToast) toast.success(t(adminKey("gmc_settingsSaved")));
      return true;
    } catch (err: any) {
      toast.error(err.message || t(adminKey("gmc_saveFailed")));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const validateStep1 = async () => {
    setErrorMsg(null);
    if (!merchantId) {
      toast.error(t(adminKey("gmc_merchantIdRequired")));
      return;
    }
    if (!serviceAccountJson && !keySaved) {
      toast.error(t(adminKey("gmc_keyRequired")));
      return;
    }
    if (serviceAccountJson) {
      try {
        JSON.parse(serviceAccountJson);
      } catch (e) {
        toast.error(t(adminKey("gmc_keyInvalid")));
        return;
      }
    }
    
    // Save before moving to next step so backend can use credentials
    const saved = await handleSave(false);
    if (saved) setCurrentStep(2);
  };

  const validateStep2 = async () => {
    setErrorMsg(null);
    if (!dataSourceId) {
      toast.error(t(adminKey("gmc_dataSourceRequired")));
      return;
    }
    const saved = await handleSave(false);
    if (saved) setCurrentStep(3);
  };

  const fetchSources = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/google-merchant/sources");
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || t(adminKey("gmc_fetchSourcesFailed")));
      }
      
      const data = await res.json();
      if (data.sources && data.sources.length > 0) {
        setSources(data.sources);
        toast.success(t(adminKey("gmc_foundSources"), { n: data.sources.length }));
      } else {
        toast.info(t(adminKey("gmc_noSources")));
        setSources([]);
      }
    } catch (err: any) {
      const msg = err.message || t(adminKey("gmc_errorOccurred"));
      toast.error(msg);
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const registerDeveloper = async () => {
    if (!developerEmail) {
      toast.error(t(adminKey("gmc_enterDeveloperEmail")));
      return;
    }
    setRegistering(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/google-merchant/register", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerEmail, merchantId: registerMerchantId || merchantId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(adminKey("gmc_registerFailed")));
      toast.success(t(adminKey("gmc_registered")));
    } catch (err: any) {
      const msg = err.message || t(adminKey("gmc_errorOccurred"));
      toast.error(msg);
      setErrorMsg(msg);
    } finally {
      setRegistering(false);
    }
  };

  const grantAccess = async () => {
    if (!developerEmail) {
      toast.error(t(adminKey("gmc_enterDeveloperEmail")));
      return;
    }
    setRegistering(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/google-merchant/grant-access", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerEmail, merchantId: registerMerchantId || merchantId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t(adminKey("gmc_grantFailed")));
      toast.success(t(adminKey("gmc_granted")));
    } catch (err: any) {
      const msg = err.message || t(adminKey("gmc_errorOccurred"));
      toast.error(msg);
      setErrorMsg(msg);
    } finally {
      setRegistering(false);
    }
  };

  const syncProducts = async () => {
    setSyncing(true);
    setErrorMsg(null);
    toast.info(t(adminKey("gmc_syncStarting")));
    try {
      const res = await fetch("/api/google-merchant/sync", {
        method: "POST",
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || t(adminKey("gmc_syncFailed")));
      }
      toast.success(t(adminKey("gmc_syncDone"), { n: data.count || 0 }));
    } catch (err: any) {
      const msg = err.message || t(adminKey("gmc_errorOccurred"));
      toast.error(t(adminKey("gmc_syncError"), { message: msg }));
      setErrorMsg(msg);
    } finally {
      setSyncing(false);
    }
  };

  const clearProducts = async () => {
    setClearing(true);
    setErrorMsg(null);
    toast.info(t(adminKey("gmc_clearing")));
    try {
      const res = await fetch("/api/google-merchant/clear", {
        method: "POST",
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || t(adminKey("gmc_clearFailed")));
      }
      toast.success(t(adminKey("gmc_clearDone"), { n: data.count || 0 }));
    } catch (err: any) {
      const msg = err.message || t(adminKey("gmc_errorOccurred"));
      toast.error(msg);
      setErrorMsg(msg);
    } finally {
      setClearing(false);
    }
  };

  if (isInitializing) {
    return <Gutter className="gm-settings"><p>{t(adminKey("gmc_loading"))}</p></Gutter>;
  }

  return (
    <Gutter className="gm-settings">
      <div>
        <h1 className="gm-settings__title">{t(adminKey("gmc_title"))}</h1>
        <p className="gm-settings__subtitle">{t(adminKey("gmc_subtitle"))}</p>

        {/* Stepper Indicator */}
        <div className="gm-settings__stepper">
          {[1, 2, 3].map((step) => (
            <React.Fragment key={step}>
              <div 
                className={`gm-settings__step ${currentStep === step ? 'gm-settings__step--active' : currentStep > step ? 'gm-settings__step--completed' : ''}`}
              >
                {currentStep > step ? "✓" : step}
              </div>
              {step < 3 && (
                <div className={`gm-settings__step-line ${currentStep > step ? 'gm-settings__step-line--completed' : ''}`}></div>
              )}
            </React.Fragment>
          ))}
        </div>

        {errorMsg && (
          <div style={{ backgroundColor: 'rgba(220, 38, 38, 0.1)', border: '1px solid #dc2626', color: '#dc2626', padding: '16px', borderRadius: '4px', marginBottom: '24px', userSelect: 'text' }}>
            <strong>{t(adminKey("gmc_error"))}</strong>
            <p style={{ marginTop: '8px', wordBreak: 'break-word', lineHeight: '1.5' }}>{errorMsg}</p>
          </div>
        )}

        {/* Step 1: Credentials */}
        {currentStep === 1 && (
          <div className="gm-settings__panel">
            <h2>{t(adminKey("gmc_step1Title"))}</h2>
            <p>{t(adminKey("gmc_step1Text"))}</p>
            
            <div className="gm-settings__field">
              <label>{t(adminKey("gmc_merchantId"))}</label>
              <TextInput
                path="merchantId"
                value={merchantId}
                onChange={(e) => setMerchantId(e.target.value)}
                placeholder={t(adminKey("gmc_merchantIdPlaceholder"))}
              />
            </div>

            <div className="gm-settings__field">
              <label>{t(adminKey("gmc_keyLabel"))}</label>
              
              <details style={{ fontSize: '13px', color: 'var(--theme-elevation-500)', marginBottom: '16px' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 500, color: 'var(--theme-elevation-800)' }}>{t(adminKey("gmc_howTo"))}</summary>
                <ol style={{ marginTop: '8px', paddingLeft: '20px', lineHeight: '1.6' }}>
                  <li>{t(adminKey("gmc_how1"))} <a href="https://console.cloud.google.com/iam-admin/serviceaccounts" target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', color: 'inherit' }}>Google Cloud Console</a></li>
                  <li>{t(adminKey("gmc_how2"))}</li>
                  <li>{t(adminKey("gmc_how3"))}</li>
                  <li>{t(adminKey("gmc_how4"))}</li>
                  <li>{t(adminKey("gmc_how5"))}</li>
                  <li>{t(adminKey("gmc_how6"))} <a href="https://merchants.google.com/" target="_blank" rel="noreferrer" style={{ textDecoration: 'underline', color: 'inherit' }}>Google Merchant Center</a></li>
                </ol>
              </details>

              <TextareaInput
                path="serviceAccountJson"
                value={serviceAccountJson}
                rows={10}
                onChange={(e) => setServiceAccountJson(e.target.value)}
                style={{ minHeight: '200px', fontFamily: 'monospace' }}
                placeholder={keySaved ? t(adminKey("gmc_keySavedPlaceholder")) : '{ "type": "service_account", "project_id": "..." }'}
              />
            </div>

            <div className="gm-settings__actions">
              <Button onClick={validateStep1} disabled={saving} buttonStyle="primary">
                {saving ? t(adminKey("gmc_validating")) : t(adminKey("gmc_nextStep"))}
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Data Source Configuration */}
        {currentStep === 2 && (
          <div className="gm-settings__panel">
            <h2>{t(adminKey("gmc_step2Title"))}</h2>
            <p>{t(adminKey("gmc_step2Text"))}</p>
            
            <div className="gm-settings__field" style={{ paddingBottom: '24px', marginBottom: '24px', borderBottom: '1px solid var(--theme-elevation-150)' }}>
              <label>{t(adminKey("gmc_registerEmail"))}</label>
              <div className="gm-settings__input-row" style={{ marginBottom: '8px' }}>
                <div>
                  <TextInput
                    path="developerEmail"
                    value={developerEmail}
                    onChange={(e) => setDeveloperEmail(e.target.value)}
                    placeholder={t(adminKey("gmc_developerEmailPlaceholder"))}
                  />
                </div>
              </div>
              <div className="gm-settings__input-row">
                <div>
                  <TextInput
                    path="registerMerchantId"
                    value={registerMerchantId || merchantId}
                    onChange={(e) => setRegisterMerchantId(e.target.value)}
                    placeholder={t(adminKey("gmc_registerMerchantPlaceholder"))}
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <Button onClick={registerDeveloper as any} disabled={registering} buttonStyle="secondary">
                    {registering ? t(adminKey("gmc_processing")) : t(adminKey("gmc_registerApi"))}
                  </Button>
                  <Button onClick={grantAccess as any} disabled={registering} buttonStyle="secondary">
                    {registering ? t(adminKey("gmc_processing")) : t(adminKey("gmc_grantAccess"))}
                  </Button>
                </div>
              </div>
              <p className="field-note">{t(adminKey("gmc_registerNote"))}</p>
            </div>

            <div className="gm-settings__field">
              <label>{t(adminKey("gmc_fetchSourceId"))}</label>
              <div className="gm-settings__input-row">
                <div>
                  {sources.length > 0 ? (
                    <SelectInput
                      path="dataSourceId"
                      name="dataSourceId"
                      options={sources.map(s => ({ label: `${s.displayName} (${s.dataSourceId})`, value: s.dataSourceId }))}
                      value={dataSourceId}
                      onChange={(selected: any) => setDataSourceId(selected ? selected.value : "")}
                    />
                  ) : (
                    <TextInput
                      path="dataSourceId"
                      value={dataSourceId}
                      onChange={(e) => setDataSourceId(e.target.value)}
                      placeholder={t(adminKey("gmc_dataSourcePlaceholder"))}
                    />
                  )}
                </div>
                <Button onClick={fetchSources as any} disabled={loading} buttonStyle="secondary">
                  {loading ? t(adminKey("gmc_fetching")) : t(adminKey("gmc_fetchSources"))}
                </Button>
              </div>
            </div>

            <div className="gm-settings__actions gm-settings__actions--between">
              <Button onClick={() => setCurrentStep(1)} buttonStyle="secondary">{t(adminKey("gmc_back"))}</Button>
              <Button onClick={validateStep2} disabled={saving} buttonStyle="primary">
                {saving ? t(adminKey("gmc_saving")) : t(adminKey("gmc_nextStep"))}
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Sync Products */}
        {currentStep === 3 && (
          <div className="gm-settings__panel">
            <div className="gm-settings__center-text">
              <div className="gm-settings__success-icon">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path></svg>
              </div>
              <h2>{t(adminKey("gmc_readyTitle"))}</h2>
              <p>{t(adminKey("gmc_readyText"))}</p>
            </div>
            
            <div className="gm-settings__field" style={{ paddingBottom: '24px', marginBottom: '24px', borderBottom: '1px solid var(--theme-elevation-150)', marginTop: '24px' }}>
              <label>{t(adminKey("gmc_salesChannel"))}</label>
              <SelectInput
                path="salesChannelId"
                name="salesChannelId"
                options={availableChannels}
                value={salesChannelId}
                onChange={(selected: any) => {
                  const newSalesChannelId = selected ? selected.value : "";
                  setSalesChannelId(newSalesChannelId);
                  setTimeout(() => handleSave(false, { salesChannelId: newSalesChannelId }), 100);
                }}
              />
              <p className="field-note">{t(adminKey("gmc_salesChannelNote"))}</p>
            </div>

            <div className="gm-settings__field" style={{ paddingBottom: '24px', marginBottom: '24px', borderBottom: '1px solid var(--theme-elevation-150)' }}>
              <label>{t(adminKey("gmc_targetCountry"))}</label>
              <SelectInput
                path="targetCountryId"
                name="targetCountryId"
                options={availableCountries}
                value={targetCountryId}
                onChange={(selected: any) => {
                  const newTargetCountryId = selected ? selected.value : "";
                  setTargetCountryId(newTargetCountryId);
                  setTimeout(() => handleSave(false, { targetCountryId: newTargetCountryId }), 100);
                }}
              />
              <p className="field-note">{t(adminKey("gmc_targetCountryNote"))}</p>
            </div>

            <div className="gm-settings__actions gm-settings__actions--center" style={{ gap: '12px' }}>
              <Button onClick={() => setCurrentStep(2)} buttonStyle="secondary">{t(adminKey("gmc_back"))}</Button>
              <Button onClick={clearProducts as any} disabled={clearing || syncing || !dataSourceId} buttonStyle="secondary">
                {clearing ? t(adminKey("gmc_clearingBtn")) : t(adminKey("gmc_clearBtn"))}
              </Button>
              <Button onClick={syncProducts as any} disabled={syncing || clearing || !salesChannelId || !targetCountryId} buttonStyle="primary">
                {syncing ? t(adminKey("gmc_syncing")) : t(adminKey("gmc_startSync"))}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Gutter>
  );
};
