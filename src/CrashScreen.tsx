import { Component, useState, type ReactNode } from 'react';
import { saveBackupFile } from './backupNow';

/**
 * Catches an error while drawing any page. Without it React takes the whole app away and leaves a blank screen. The
 * saved books are not touched; going to another page (the phone's Back, or Home) draws the app again.
 */
export class CrashGuard extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidMount() {
    window.addEventListener('hashchange', this.reset);
  }

  componentWillUnmount() {
    window.removeEventListener('hashchange', this.reset);
  }

  reset = () => {
    if (this.state.error) this.setState({ error: undefined });
  };

  render() {
    return this.state.error ? <CrashScreen error={this.state.error} /> : this.props.children;
  }
}

function goHome() {
  // On Home already, there is no page change to draw the app again: load it afresh.
  if (window.location.hash.replace(/^#\/?/, '')) window.location.hash = '';
  else window.location.reload();
}

function CrashScreen({ error }: { error: Error }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  async function backup() {
    setSaving(true);
    setNote('');
    try {
      const how = await saveBackupFile();
      setNote(how === 'cancelled' ? '' : 'Backup saved.');
    } catch {
      setNote('The backup could not be saved. Load the page again, then try from Settings.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <main className="page crash" role="alert">
      <img src="/mascot/cat-sad.png" alt="" width={150} />
      <h1>Something broke on this page</h1>
      <p>Your books and notes are still saved on this device.</p>
      <div className="crash-actions">
        <button type="button" className="btn primary" onClick={() => window.location.reload()}>
          Load again
        </button>
        <button type="button" className="btn" onClick={goHome}>
          Go to Home
        </button>
        <button type="button" className="btn" disabled={saving} onClick={() => void backup()}>
          {saving ? 'Saving…' : 'Save a backup'}
        </button>
      </div>
      {note && <p role="status">{note}</p>}
      <details>
        <summary>What went wrong</summary>
        <p>{error.message || error.name}</p>
      </details>
    </main>
  );
}
