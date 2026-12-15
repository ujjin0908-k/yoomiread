export function guardVersions(db, hooks) {
    db.on('versionchange', () => {
        db.close();
        hooks.reload();
        return false;
    });
    return db.open().then(() => undefined, async (e) => {
        if (e?.name !== 'VersionError')
            throw e;
        if (hooks.tried.get()) {
            hooks.say('This copy of YoomiRead is older than your saved books. Close the app completely and open it again while online.');
            return;
        }
        hooks.tried.set();
        hooks.say('Updating YoomiRead…');
        await hooks.update().catch(() => undefined);
        hooks.reload();
    });
}
/** The real hooks, for the browser. */
export function browserHooks() {
    const KEY = 'yoomiread-version-reload';
    return {
        reload: () => window.location.reload(),
        update: async () => {
            const reg = await navigator.serviceWorker?.getRegistration();
            await reg?.update();
        },
        tried: {
            get: () => {
                try {
                    return sessionStorage.getItem(KEY) === '1';
                }
                catch {
                    return false;
                }
            },
            set: () => {
                try {
                    sessionStorage.setItem(KEY, '1');
                }
                catch {
                    // Without storage a second try can happen once more; reloads still stop when the versions match.
                }
            },
        },
        say: (text) => {
            const el = document.createElement('p');
            el.className = 'version-note';
            el.setAttribute('role', 'status');
            el.textContent = text;
            document.body.appendChild(el);
        },
    };
}
