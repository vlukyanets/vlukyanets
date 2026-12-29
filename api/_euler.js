// The Project Euler progress banner for the README terminal, a 200x60 PNG drawn by their site.
// Files starting with "_" are not routes.
const BANNER = 'https://projecteuler.net/profile/darkness.prophet.png';
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

// the last banner a warm function has seen, for when Project Euler is down
let last = null;

// { href, fresh }: a data URI, or null when there is no banner to show
module.exports = async () => {
  try {
    const response = await fetch(BANNER, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Project Euler responded ${response.status}`);
    const image = Buffer.from(await response.arrayBuffer());
    // an error page can come with status 200
    if (!image.subarray(0, PNG.length).equals(PNG)) throw new Error('Project Euler did not send a PNG');
    last = `data:image/png;base64,${image.toString('base64')}`;
    return { href: last, fresh: true };
  } catch (err) {
    console.error(err);
    return { href: last, fresh: false };
  }
};

// for the tests
module.exports.forget = () => { last = null; };
