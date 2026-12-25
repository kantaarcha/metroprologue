import { useEffect, useState } from 'react';
import { sfx } from '../utils/sound';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  LogOut,
  X,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { useTransitStore } from '../store/useTransitStore';
import type { TransitProjectData } from '../types/transit';

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

const MAX_PAYLOAD_BYTES = 900000;

interface NetworkDocData {
  ownerId: string;
  title: string;
  schemaVersion: number;
  payloadJson: string;
  stationCount: number;
  lineCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface CloudSyncModalProps {
  open: boolean;
  onClose: () => void;
  onStatusChange?: (status: CloudSyncState) => void;
}

export function CloudSyncModal({
  open,
  onClose,
  onStatusChange,
}: CloudSyncModalProps) {
  const language = useTransitStore((s) => s.language);
  const stations = useTransitStore((s) => s.stations);
  const lines = useTransitStore((s) => s.lines);
  const transfers = useTransitStore((s) => s.transfers);
  const customSystems = useTransitStore((s) => s.customSystems);
  const importProjectData = useTransitStore((s) => s.importProjectData);

  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showBrowserLink, setShowBrowserLink] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cloudMeta, setCloudMeta] = useState<{
    stationCount: number;
    lineCount: number;
    updatedLabel: string;
  } | null>(null);

  const updateStatus = (st: CloudSyncState) => {
    onStatusChange?.(st);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) {
        setCloudMeta(null);
        updateStatus('idle');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open || !user) return;
    let active = true;
    const loadMeta = async () => {
      const path = `networks/${user.uid}`;
      try {
        const snap = await getDoc(doc(db, 'networks', user.uid));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data() as NetworkDocData;
          const updatedAt = data.updatedAt?.toDate?.();
          setCloudMeta({
            stationCount: data.stationCount ?? 0,
            lineCount: data.lineCount ?? 0,
            updatedLabel: updatedAt
              ? updatedAt.toLocaleString(language === 'th' ? 'th-TH' : 'en-US')
              : '—',
          });
          updateStatus('synced');
        } else {
          setCloudMeta(null);
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.GET, path);
        }
        console.error(err);
      }
    };
    void loadMeta();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user, language]);

  if (!open) return null;

  const standaloneUrl = new URL(window.location.href);
  const isEmbedded = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setNotice(null);
    setShowBrowserLink(false);

    if (standaloneUrl.hostname === '127.0.0.1') {
      standaloneUrl.hostname = 'localhost';
      window.location.replace(standaloneUrl.toString());
      return;
    }

    setBusy(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        isEmbedded ||
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request'
      ) {
        setShowBrowserLink(true);
      }
      if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          language === 'th'
            ? `โดเมน ${window.location.hostname} ยังไม่ได้รับอนุญาตใน Firebase Auth กรุณารอ ~60 วินาทีแล้วรีเฟรชหน้าเว็บ`
            : `Domain ${window.location.hostname} is not yet authorized in Firebase Auth. Please wait ~60s and reload.`
        );
      } else {
        setErrorMsg(
          language === 'th'
            ? `ไม่สามารถเข้าสู่ระบบได้ (${code || 'error'}) กรุณาลองอีกครั้งหรือเปิดในแท็บเบราว์เซอร์ใหม่`
            : `Could not sign in (${code || 'error'}). Please retry or open in a standalone browser tab.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setNotice(null);
    await signOut(auth);
    setCloudMeta(null);
    updateStatus('idle');
  };

  const handleSaveToCloud = async () => {
    let activeUser = user;
    setErrorMsg(null);
    setNotice(null);

    if (!activeUser) {
      await handleGoogleSignIn();
      activeUser = auth.currentUser;
      if (!activeUser) return;
    }

    const payload: TransitProjectData & {
      transfers?: typeof transfers;
      customSystems?: typeof customSystems;
    } = {
      schemaVersion: 1,
      stations,
      lines,
      transfers,
      customSystems,
    };

    const payloadJson = JSON.stringify(payload);
    if (payloadJson.length > MAX_PAYLOAD_BYTES) {
      setErrorMsg(
        language === 'th'
          ? 'ขนาดโครงข่ายเกิน 900 KB สำหรับเอกสาร Cloud เดียว แนะนำให้สำรองเป็นไฟล์ .json แทน'
          : 'Network size exceeds the 900 KB single-document Cloud limit. Please export as JSON.'
      );
      return;
    }

    const stationCount = Object.keys(stations).length;
    const lineCount = Object.keys(lines).length;
    const path = `networks/${activeUser.uid}`;

    setBusy(true);
    updateStatus('syncing');
    try {
      const ref = doc(db, 'networks', activeUser.uid);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        const prev = existing.data() as NetworkDocData;
        await setDoc(ref, {
          ownerId: activeUser.uid,
          title: 'Metroprologue Network',
          schemaVersion: 1,
          payloadJson,
          stationCount,
          lineCount,
          createdAt: prev.createdAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: activeUser.uid,
          title: 'Metroprologue Network',
          schemaVersion: 1,
          payloadJson,
          stationCount,
          lineCount,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setCloudMeta({
        stationCount,
        lineCount,
        updatedLabel: new Date().toLocaleString(
          language === 'th' ? 'th-TH' : 'en-US'
        ),
      });
      setNotice(
        language === 'th'
          ? 'บันทึกขึ้น Cloud เรียบร้อยแล้ว! เปิดจาก iPad ด้วยบัญชี Google เดียวกันเพื่อโหลดได้ทันที'
          : 'Saved to Cloud! Open on your iPad with the same Google account to load.'
      );
      updateStatus('synced');
      sfx.syncOk();
    } catch (err) {
      updateStatus('error');
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      setErrorMsg(
        language === 'th'
          ? `บันทึกไม่สำเร็จ: ${msg}`
          : `Failed to save: ${msg}`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLoadFromCloud = async () => {
    if (!user) return;
    setErrorMsg(null);
    setNotice(null);

    const path = `networks/${user.uid}`;
    setBusy(true);
    updateStatus('syncing');
    try {
      const snap = await getDoc(doc(db, 'networks', user.uid));
      if (!snap.exists()) {
        setNotice(
          language === 'th'
            ? 'ยังไม่มีข้อมูลที่บันทึกไว้บน Cloud สำหรับบัญชีนี้'
            : 'No saved Cloud network found for this account yet.'
        );
        updateStatus('idle');
        return;
      }

      const data = snap.data() as NetworkDocData;
      const parsed = JSON.parse(data.payloadJson) as TransitProjectData & {
        transfers?: typeof transfers;
        customSystems?: typeof customSystems;
      };

      const localHasData = Object.keys(lines).length > 0 || Object.keys(stations).length > 0;
      if (localHasData) {
        const msg =
          language === 'th'
            ? `ต้องการแทนที่ข้อมูลในเครื่องด้วยข้อมูลบน Cloud (${data.lineCount} สาย / ${data.stationCount} สถานี) หรือไม่?`
            : `Replace local data with Cloud snapshot (${data.lineCount} lines / ${data.stationCount} stations)?`;
        if (!window.confirm(msg)) {
          updateStatus('synced');
          return;
        }
      }

      importProjectData({
        schemaVersion: parsed.schemaVersion ?? 1,
        stations: parsed.stations ?? {},
        lines: parsed.lines ?? {},
      });
      if (Array.isArray(parsed.transfers)) {
        useTransitStore.setState({ transfers: parsed.transfers });
      }
      if (parsed.customSystems && typeof parsed.customSystems === 'object') {
        useTransitStore.setState({ customSystems: parsed.customSystems });
      }

      setNotice(
        language === 'th'
          ? 'โหลดโครงข่ายจาก Cloud สำเร็จแล้ว!'
          : 'Loaded network from Cloud!'
      );
      sfx.syncOk();
      updateStatus('synced');
    } catch (err) {
      updateStatus('error');
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        handleFirestoreError(err, OperationType.GET, path);
      }
      setErrorMsg(
        language === 'th'
          ? `โหลดข้อมูลไม่สำเร็จ: ${msg}`
          : `Failed to load: ${msg}`
      );
    } finally {
      setBusy(false);
    }
  };

  const localStations = Object.keys(stations).length;
  const localLines = Object.keys(lines).length;

  return (
    <div
      className="mp-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Cloud Sync"
    >
      <div className="mp-cloud-card" onClick={(e) => e.stopPropagation()}>
        <div className="mp-cloud-head">
          <span className="mp-cloud-title">
            <Cloud size={17} />
            <span>{language === 'th' ? 'Cloud Sync (PC ↔ iPad)' : 'Cloud Sync (PC ↔ iPad)'}</span>
          </span>
          <button type="button" className="mp-mini-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="mp-cloud-body">
          {!user ? (
            <>
              <p className="mp-cloud-desc">
                {language === 'th'
                  ? 'เข้าสู่ระบบด้วย Google เพื่อซิงก์สถานี สาย ชานชาลา และตารางรถไฟทั้งหมดระหว่างคอมพิวเตอร์ / Mac และ iPad แบบส่วนตัว'
                  : 'Sign in with Google to privately sync your stations, lines, platforms, and timetables across PC/Mac and iPad.'}
              </p>
              <button
                type="button"
                className="mp-btn-primary"
                onClick={handleGoogleSignIn}
                disabled={busy}
                style={{ width: '100%', justifyContent: 'center', height: 40 }}
              >
                <Cloud size={15} />
                <span>
                  {language === 'th'
                    ? 'เข้าสู่ระบบด้วย Google'
                    : 'Sign in with Google'}
                </span>
              </button>
            </>
          ) : (
            <>
              <div className="mp-cloud-user-box">
                <div className="mp-cloud-user-meta">
                  <strong>{user.displayName || user.email}</strong>
                  <span>{user.email}</span>
                </div>
                <button
                  type="button"
                  className="mp-btn-ghost"
                  onClick={handleSignOut}
                  disabled={busy}
                  title={language === 'th' ? 'ออกจากระบบ' : 'Sign out'}
                >
                  <LogOut size={14} />
                </button>
              </div>

              <div className="mp-cloud-compare">
                <div className="mp-cloud-stat-tile">
                  <span className="mp-cloud-stat-label">
                    {language === 'th' ? 'ในเครื่องนี้' : 'On this device'}
                  </span>
                  <strong className="mp-cloud-stat-val">
                    {localLines} {language === 'th' ? 'สาย' : 'lines'} · {localStations}{' '}
                    {language === 'th' ? 'สถานี' : 'st.'}
                  </strong>
                </div>

                <div className="mp-cloud-stat-tile">
                  <span className="mp-cloud-stat-label">
                    {language === 'th' ? 'บน Cloud' : 'In Cloud'}
                  </span>
                  <strong className="mp-cloud-stat-val">
                    {cloudMeta
                      ? `${cloudMeta.lineCount} ${language === 'th' ? 'สาย' : 'lines'} · ${cloudMeta.stationCount} ${language === 'th' ? 'สถานี' : 'st.'}`
                      : language === 'th'
                        ? 'ยังไม่มีข้อมูล'
                        : 'Empty'}
                  </strong>
                </div>
              </div>

              {cloudMeta && (
                <div className="mp-cloud-saved-at">
                  {language === 'th'
                    ? `บันทึกล่าสุด: ${cloudMeta.updatedLabel}`
                    : `Last saved: ${cloudMeta.updatedLabel}`}
                </div>
              )}

              <div className="mp-cloud-actions">
                <button
                  type="button"
                  className="mp-cloud-action-btn is-primary"
                  onClick={handleSaveToCloud}
                  disabled={busy}
                >
                  <CloudUpload size={17} />
                  <span className="mp-cloud-action-text">
                    <strong>{language === 'th' ? 'บันทึกลง Cloud' : 'Save to Cloud'}</strong>
                    <small>
                      {language === 'th'
                        ? 'อัปโหลดข้อมูลจากเครื่องนี้ไปเก็บไว้บน Cloud'
                        : 'Upload this device’s network to Cloud'}
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  className="mp-cloud-action-btn is-secondary"
                  onClick={handleLoadFromCloud}
                  disabled={busy || !cloudMeta}
                >
                  <CloudDownload size={17} />
                  <span className="mp-cloud-action-text">
                    <strong>{language === 'th' ? 'โหลดจาก Cloud' : 'Load from Cloud'}</strong>
                    <small>
                      {language === 'th'
                        ? 'ดึงข้อมูลล่าสุดจาก Cloud มาเปิดในเครื่องนี้'
                        : 'Download the latest Cloud snapshot here'}
                    </small>
                  </span>
                </button>
              </div>
            </>
          )}

          {errorMsg && (
            <div className="mp-cloud-alert" role="alert">
              {errorMsg}
              {showBrowserLink && (
                <div style={{ marginTop: 6 }}>
                  <a
                    href={standaloneUrl.toString()}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {language === 'th'
                      ? 'เปิดในเบราว์เซอร์เพื่อเข้าสู่ระบบ'
                      : 'Open in Browser to Sign In'}
                  </a>
                </div>
              )}
            </div>
          )}

          {notice && !errorMsg && (
            <div
              className="mp-cloud-status-row"
              style={{
                borderColor: 'rgba(22, 163, 74, 0.35)',
                color: '#16a34a',
              }}
            >
              <span>{notice}</span>
            </div>
          )}

          <div className="mp-cloud-note">
            {language === 'th'
              ? 'ข้อมูลเก็บแบบส่วนตัวเฉพาะบัญชีของคุณเท่านั้น (Firebase Firestore • Singapore) และยังใช้ Export / Import .json ได้ตลอดครับ'
              : 'Stored privately for your account only (Firebase Firestore • Singapore). JSON Export / Import remains available anytime.'}
          </div>
        </div>
      </div>
    </div>
  );
}
