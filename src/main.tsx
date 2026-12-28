import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { CrashGuard } from './CrashScreen';
import { initMotion } from './motion';
import { startAccount } from './account';
// These two belong to pages that are fetched later: kept here so all styles stay in one file and in the same order.
import './world/world.css';
import './speech/speech.css';
import './styles.css';
import './motion.css';
import './loud.css';

initMotion();
// The saved books and this copy of the app must be the same version (src/dbOpen.ts).
void Promise.all([import('./db'), import('./dbOpen')]).then(([{ db }, { guardVersions, browserHooks }]) => guardVersions(db, browserHooks()));
// Old pictures become bytes, so Safari can keep saving books that have a cover.
void import('./db').then(({ storePicturesAsBytes }) => storePicturesAsBytes()).catch((e) => console.warn('Pictures were not converted:', e));
// Ask the browser to keep the saved books, so it does not clear them to free space (src/keepData.ts).
void import('./keepData').then(({ askToKeepData }) => askToKeepData());
void import('./backdrop').then(({ movePhoneBackdropToBook }) => movePhoneBackdropToBook()).catch((e) => console.warn('The background was not moved:', e));

// Development only: `?seed=world` adds a full-size test book for the Living Book (src/dev/seedWorld.ts).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed')) {
  void import('./dev/seedWorld').then(({ seedWorld }) => seedWorld()).then((id) => console.info('Test book added:', id));
}

// A saved sign-in for YoomiRead AI, or one coming back from Google, Apple or the email link.
void startAccount().then(() => import('./syncRun').then(({ startSync }) => startSync()));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGuard>
      <App />
    </CrashGuard>
  </StrictMode>,
);

// Offline support for the installed app. Not in dev, where files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Offline mode is not available:', e));
  });
  // A new version took over: reload once so the page and its files match. Reading spots are saved, so nothing is lost.
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) {
      reloaded = true;
      window.location.reload();
    }
  });
}
