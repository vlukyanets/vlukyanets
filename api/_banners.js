// Progress banners for the README terminal, drawn by the sites themselves.
// Files starting with "_" are not routes.
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

const BANNERS = {
  euler: {
    url: 'https://projecteuler.net/profile/darkness.prophet.png',
    type: 'image/png',
    isImage: (data) => data.subarray(0, PNG.length).equals(PNG),
  },
  codewars: {
    url: 'https://www.codewars.com/users/vlukyanets/badges/large',
    type: 'image/svg+xml',
    isImage: (data) => /^\s*(<\?xml[^>]*>\s*)?<svg[\s>]/.test(data.toString()),
  },
};

// the last banners a warm function has seen, for when a site is down
let last = {};

// { href, fresh }: a data URI, or undefined when there is no banner to show
module.exports = async (name) => {
  const { url, type, isImage } = BANNERS[name];
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`${url} responded ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    // an error page can come with status 200
    if (!isImage(data)) throw new Error(`${url} did not send an image`);
    last[name] = `data:${type};base64,${data.toString('base64')}`;
    return { href: last[name], fresh: true };
  } catch (err) {
    console.error(err);
    return { href: last[name], fresh: false };
  }
};

// for the tests
module.exports.forget = () => { last = {}; };
