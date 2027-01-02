// Is there a newer WordTrail? Two separate questions:
// - on GitHub: a release newer than this one (asked at most twice a day, and only if the learner lets us);
// - on this computer: newer files already in the folder (update.cmd put them there) waiting for a reload.
export const REPO = 'Mohamed-Ahmed-65/wordtrail';
export const RELEASES = `https://github.com/${REPO}/releases/latest`;
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const EVERY = 12 * 3600000;

const parts = (version) => String(version).replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
// True when `a` is a later version than `b`.
export function newer(a, b) {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

const running = () => chrome.runtime.getManifest().version;

// The version of the files in the folder now. An extension loaded from a folder reads them from disk.
export async function onDisk() {
  try {
    const { version } = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    return newer(version, running()) ? version : '';
  } catch { return ''; }
}

// The latest release's version when it is newer than this one, or ''. `force` asks GitHub again now.
export async function latest({ force = false } = {}) {
  let kept = (await chrome.storage.local.get('update')).update;
  if (force || !kept || Date.now() - kept.at > EVERY) {
    // Offline, no release yet, or GitHub has had enough of us for an hour: try again another day.
    // Only a check the learner asked for says that it failed.
    const response = await fetch(API, { headers: { accept: 'application/vnd.github+json' }, cache: 'no-store' })
      .catch((e) => { if (force) throw e; return null; });
    if (!response?.ok) {
      if (force) throw new Error(`GitHub ${response.status}`);
      return '';
    }
    const release = await response.json();
    kept = { at: Date.now(), version: String(release.tag_name || '').replace(/^v/i, '') };
    await chrome.storage.local.set({ update: kept });
  }
  return newer(kept.version, running()) ? kept.version : '';
}
