async function getVideos() {
  try {
    const url = "https://www.googleapis.com/youtube/v3/search?key=" + process.env.YOUTUBE_API_KEY + "&channelId=" + process.env.YOUTUBE_CHANNEL_ID + "&part=snippet&order=date&maxResults=10&type=video";
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (!res.ok) return [];
    const json = await res.json();
    return json.items || [];
  } catch (e) {
    return [];
  }
}

async function getInstagramToken() {
  try {
    const res = await fetch(process.env.STRAPI_URL + "/api/site-setting", {
      headers: { Authorization: "Bearer " + process.env.STRAPI_API_TOKEN },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.data.instagram_token || null;
  } catch (e) {
    return null;
  }
}

async function getPosts() {
  const token = await getInstagramToken();
  if (!token) return [];
  try {
    const url = "https://graph.instagram.com/me/media?fields=id,caption,media_type,media_url,permalink,thumbnail_url&access_token=" + token + "&limit=10";
    const res = await fetch(url, { next: { revalidate: 60 } });
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch (e) {
    return [];
  }
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); })
    .replace(/&#x([0-9a-f]+);/gi, function (m, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function postLabel(post) {
  if (post.media_type === "VIDEO") return "Reel";
  if (post.media_type === "CAROUSEL_ALBUM") return "Carousel";
  return "Post";
}

// Repeat the list until it is long enough to fill a wide screen, then double it so the loop is seamless.
function buildTrack(items) {
  let base = items.slice();
  while (base.length < 8) base = base.concat(items);
  return { base: base, all: base.concat(base) };
}

const css = `
.sl-lane{overflow:hidden;padding:10px 0 14px;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
.sl-track{display:flex;width:max-content;animation:sl-left var(--sl-dur,50s) linear infinite}
.sl-track.sl-r{animation-name:sl-right}
.sl-lane:hover .sl-track,.sl-lane:focus-within .sl-track{animation-play-state:paused}
@keyframes sl-left{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes sl-right{from{transform:translateX(-50%)}to{transform:translateX(0)}}
.sl-tile{position:relative;display:block;flex:none;margin-right:16px;border-radius:8px;overflow:hidden;border:1px solid rgba(242,232,221,.1);background:#000;transition:transform .3s ease,box-shadow .3s ease,border-color .3s ease}
.sl-tile:hover,.sl-tile:focus-visible{transform:translateY(-6px) scale(1.03);box-shadow:0 18px 30px rgba(0,0,0,.6);border-color:rgba(232,179,76,.6);z-index:2}
.sl-yt{width:clamp(250px,26vw,340px);aspect-ratio:16/9}
.sl-ig{width:clamp(150px,15vw,190px);aspect-ratio:1/1}
.sl-tile img{width:100%;height:100%;object-fit:cover;display:block}
.sl-cap{position:absolute;left:0;right:0;bottom:0;padding:30px 12px 10px;background:linear-gradient(transparent,rgba(0,0,0,.9));font-family:var(--font-mono);font-size:.72rem;line-height:1.3;color:#F2E8DD;opacity:0;transition:opacity .25s ease;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.sl-tile:hover .sl-cap,.sl-tile:focus-visible .sl-cap{opacity:1}
@media (hover:none){.sl-cap{opacity:1}}
.sl-chip{position:absolute;top:8px;left:8px;font-family:var(--font-mono);font-size:.62rem;letter-spacing:.16em;text-transform:uppercase;background:rgba(18,14,15,.85);color:#F2E8DD;padding:4px 7px;border-radius:3px}
.sl-play{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:#E8B34C;display:flex;align-items:center;justify-content:center}
.sl-play i{display:block;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-left:12px solid #120E0F;margin-left:3px}
@media (prefers-reduced-motion:reduce){.sl-track{animation:none}.sl-lane{overflow-x:auto;-webkit-mask-image:none;mask-image:none}}
`;

export default async function SocialLanes() {
  const results = await Promise.all([getVideos(), getPosts()]);

  const videos = results[0]
    .filter(function (v) { return v.id && v.id.videoId && v.snippet && v.snippet.thumbnails; })
    .map(function (v) {
      const t = v.snippet.thumbnails;
      return {
        href: "https://www.youtube.com/watch?v=" + v.id.videoId,
        img: (t.high || t.medium || t.default).url,
        title: decodeEntities(v.snippet.title),
      };
    });

  const posts = results[1]
    .map(function (p) {
      return {
        href: p.permalink,
        img: p.media_type === "VIDEO" ? p.thumbnail_url : p.media_url,
        label: postLabel(p),
        title: decodeEntities(p.caption || "").slice(0, 120),
      };
    })
    .filter(function (p) { return p.img && p.href; });

  if (videos.length === 0 && posts.length === 0) return null;

  const subscribeUrl = "https://www.youtube.com/channel/" + process.env.YOUTUBE_CHANNEL_ID;
  const ytTrack = buildTrack(videos);
  const igTrack = buildTrack(posts);

  return (
    <section id="social" className="py-20 border-t border-cream/10">
      <style>{css}</style>

      <div className="px-8 md:px-16 flex flex-wrap items-end justify-between gap-6 border-b border-cream/10 pb-5 mb-10">
        <div>
          <span className="block font-mono text-xs tracking-[0.2em] uppercase text-gold mb-2">Now Screening</span>
          <h2 className="font-display text-4xl md:text-5xl text-cream">Two Feeds, One Screen</h2>
        </div>
        <div className="flex flex-wrap gap-3">
          {videos.length > 0 ? (
            <a href={subscribeUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-xs tracking-widest uppercase text-gold border border-gold px-4 py-3 rounded-sm hover:bg-gold hover:text-backdrop transition">Subscribe on YouTube</a>
          ) : null}
          {posts.length > 0 ? (
            <a href="https://www.instagram.com/thatfilmydude" target="_blank" rel="noopener noreferrer" className="font-mono text-xs tracking-widest uppercase text-gold border border-gold px-4 py-3 rounded-sm hover:bg-gold hover:text-backdrop transition">Follow on Instagram</a>
          ) : null}
        </div>
      </div>

      {videos.length > 0 ? (
        <div className="mb-6">
          <div className="px-8 md:px-16 flex items-center gap-4 mb-1">
            <span className="font-mono text-xs tracking-[0.24em] uppercase text-cream">YouTube</span>
            <span className="flex-1 h-px bg-cream/10" />
            <span className="hidden sm:inline font-mono text-[11px] tracking-[0.2em] uppercase text-muted">Hover to pause</span>
          </div>
          <div className="sl-lane">
            <div className="sl-track" style={{ "--sl-dur": ytTrack.base.length * 6.5 + "s" }}>
              {ytTrack.all.map(function (v, i) {
                const dup = i >= ytTrack.base.length;
                return (
                  <a key={i} href={v.href} target="_blank" rel="noopener noreferrer" className="sl-tile sl-yt" aria-hidden={dup ? "true" : undefined} tabIndex={dup ? -1 : undefined}>
                    <img src={v.img} alt={dup ? "" : v.title} loading="lazy" />
                    <span className="sl-play"><i /></span>
                    <span className="sl-cap">{v.title}</span>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {posts.length > 0 ? (
        <div>
          <div className="px-8 md:px-16 flex items-center gap-4 mb-1">
            <span className="font-mono text-xs tracking-[0.24em] uppercase text-cream">Instagram</span>
            <span className="flex-1 h-px bg-cream/10" />
          </div>
          <div className="sl-lane">
            <div className="sl-track sl-r" style={{ "--sl-dur": igTrack.base.length * 7.5 + "s" }}>
              {igTrack.all.map(function (p, i) {
                const dup = i >= igTrack.base.length;
                return (
                  <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="sl-tile sl-ig" aria-hidden={dup ? "true" : undefined} tabIndex={dup ? -1 : undefined}>
                    <img src={p.img} alt={dup ? "" : "Instagram " + p.label.toLowerCase()} loading="lazy" />
                    <span className="sl-chip">{p.label}</span>
                    {p.title ? <span className="sl-cap">{p.title}</span> : null}
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}