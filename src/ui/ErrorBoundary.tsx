import { Component, type ReactNode } from 'react';
import { download } from '../io/export';
import { projectForFile, useStore } from '../store';

/**
 * Catches an error while the app is drawn. Without it the page goes blank and the setup is lost;
 * the setup itself lives in the store, so it can still be saved or taken one step back.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const st = useStore.getState();
    return (
      <div className="crash">
        <div className="title">The app could not draw this setup</div>
        <p>Your setup is not lost. Download a copy first, then undo the last change to continue.</p>
        <div className="buttons">
          <button className="primary" onClick={() => download(st.file?.name ?? 'setup.json', JSON.stringify(projectForFile(st.project), null, 2), 'application/json')}>
            Download the setup
          </button>
          <button
            disabled={!st.past.length}
            onClick={() => {
              useStore.getState().undo();
              this.setState({ error: null });
            }}
          >
            Undo the last change and continue
          </button>
          <button onClick={() => this.setState({ error: null })}>Try again</button>
        </div>
        <pre>{String(error.stack ?? error)}</pre>
      </div>
    );
  }
}
