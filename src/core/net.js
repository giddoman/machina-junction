'use strict';
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { pipeline } = require('stream/promises');

const UA = 'MachinaJunction-ModManager';

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`Couldn't reach ${new URL(url).host} (HTTP ${res.status})`);
  return res.json();
}

/** Downloads url to dest, reporting progress 0..1 through onProgress. */
async function download(url, dest, onProgress) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Download failed (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  let got = 0;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const body = Readable.fromWeb(res.body);
  body.on('data', (chunk) => {
    got += chunk.length;
    if (total && onProgress) onProgress(got / total);
  });
  await pipeline(body, fs.createWriteStream(dest));
  return dest;
}

/** Latest GitHub release asset whose name matches re. tag = 'latest' or a tag name. */
async function githubAsset(repo, re, tag = 'latest') {
  const url = tag === 'latest'
    ? `https://api.github.com/repos/${repo}/releases/latest`
    : `https://api.github.com/repos/${repo}/releases/tags/${tag}`;
  const rel = await getJson(url);
  const asset = (rel.assets || []).find((a) => re.test(a.name));
  if (!asset) throw new Error(`No matching download found in ${repo}`);
  return { name: asset.name, url: asset.browser_download_url, version: rel.tag_name };
}

module.exports = { getJson, download, githubAsset };
