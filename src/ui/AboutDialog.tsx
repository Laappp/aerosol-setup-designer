import { useEffect } from 'react';
import { useStore } from '../store';
// The two files that ship beside the app, so the dialog always shows the same text as they hold.
import licenseText from '../../LICENSE?raw';
import thirdPartyText from '../../public/THIRD_PARTY_LICENSES.txt?raw';

/** Where questions, bug reports and ideas go. */
const CONTACT = 'aerosolsetup@pm.me';

/** The copyright line of the LICENSE file, for example "Copyright (c) 2026 Jussi Hoivala". */
const COPYRIGHT = licenseText.split('\n').find((line) => line.startsWith('Copyright')) ?? '';

/** About the app: contact address, its license and the licenses of the libraries inside it. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  // While the dialog is open the keys belong to it: Escape closes it, and no key reaches the drawing behind,
  // where Delete would remove the selected components.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="overlay" onPointerDown={onClose}>
      <div className="dialog about" role="dialog" aria-modal="true" aria-labelledby="about-title" onPointerDown={(e) => e.stopPropagation()}>
        <div className="title" id="about-title">
          Aerosol Setup Designer
        </div>
        <div className="sub">Draw an aerosol or gas sampling setup and check its flows, dilution and losses before it is built.</div>

        <h3>Contact</h3>
        <p>
          Questions, bug reports and ideas for improvement are welcome at <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
        </p>

        <h3>License</h3>
        <p>
          {COPYRIGHT}. Released under the MIT license: you may use, copy, change and share the app, also commercially, as long as the copyright
          and license text stay with it.
        </p>
        <details>
          <summary>License text</summary>
          <pre>{licenseText}</pre>
        </details>
        <p>
          The instrument icons come from the{' '}
          <a href="https://github.com/tsipkens/aerosol-icon-project" target="_blank" rel="noreferrer">
            Aerosol icon project
          </a>{' '}
          (doi:10.5281/zenodo.22691988) and are under the GNU General Public License version 3, in ICONS_LICENSE.txt beside the app. They are in a
          file of their own, icons.js, and are not part of the app itself. Drawings exported with icons contain this artwork.
        </p>

        <h3>How the results are calculated</h3>
        <p>
          The formulas, constants and their sources, and what the app leaves out:{' '}
          <button
            type="button"
            className="link inline"
            onClick={() => {
              onClose();
              useStore.getState().showMethods('');
            }}
          >
            open the calculation notes
          </button>
          .
        </p>

        <h3>No warranty</h3>
        <p>
          The app is provided as is, without warranty of any kind. Its results are estimates. The flows, size ranges and other values of the
          listed instruments are nominal: check them against the datasheet of your own unit.
        </p>

        <h3>Third-party software</h3>
        <p>The app includes React, React DOM and Scheduler (Meta Platforms, Inc. and affiliates) and Zustand (Paul Henschel), all under the MIT license.</p>
        <details>
          <summary>Third-party license texts</summary>
          <pre>{thirdPartyText}</pre>
        </details>

        <h3>Trademarks</h3>
        <p>
          Product and company names in the component list are trademarks of their owners. They are used only to name the instruments. This
          project is not affiliated with or endorsed by any of these companies.
        </p>

        <div className="buttons end">
          <button type="button" className="primary" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
