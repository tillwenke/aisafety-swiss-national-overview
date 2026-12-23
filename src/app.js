/* Swiss AI Safety — National Overview
 * Renders a canton map coloured by the aggregate AI-safety stance of each
 * canton's parliamentarians. Hovering a canton lists its members.
 *
 * Scoring: proposer (very good) = 2, signer (good) = 1, neutral and pending = 0.
 * pending = Council of States member, who could not sign the motions.
 */

const STANCE_SCORE = { proposer: 2, signer: 1, neutral: 0, pending: 0 };
const STANCE_LABEL = { proposer: "Very good (proposer)", signer: "Good (signer)", neutral: "Neutral", pending: "No position yet (Council of States)" };
const STANCE_CLASS = { proposer: "dot-proposer", signer: "dot-signer", neutral: "dot-neutral", pending: "dot-pending" };

const NEUTRAL_COLOR = [229, 231, 235];   // grey-200
const LOW_COLOR = [187, 247, 208];       // green-200
const HIGH_COLOR = [21, 128, 61];        // green-700

function lerpColor(a, b, t) {
  return a.map((v, i) => Math.round(v + (b[i] - v) * t));
}
function css(c) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

function aggregateColor(score, maxScore) {
  if (!maxScore || score <= 0) return css(NEUTRAL_COLOR);
  const t = score / maxScore;
  // two-stop ramp: grey -> light green -> dark green
  const mid = lerpColor(NEUTRAL_COLOR, LOW_COLOR, Math.min(1, t * 2));
  const hi = lerpColor(LOW_COLOR, HIGH_COLOR, Math.max(0, t * 2 - 1));
  return css(t < 0.5 ? mid : hi);
}

async function loadJSON(url) {
  const r = await fetch(url, { cache: "no-cache" }); // revalidate, so data never lags the code
  if (!r.ok) throw new Error(`Failed to load ${url}: ${r.status}`);
  return r.json();
}

function projectFn(features, width, height) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === "number") {
      minX = Math.min(minX, c[0]); maxX = Math.max(maxX, c[0]);
      minY = Math.min(minY, c[1]); maxY = Math.max(maxY, c[1]);
    } else c.forEach(walk);
  };
  features.forEach((f) => walk(f.geometry.coordinates));
  const pad = 12;
  const latMid = (minY + maxY) / 2;
  const kx = Math.cos((latMid * Math.PI) / 180);
  const sx = (width - 2 * pad) / ((maxX - minX) * kx);
  const sy = (height - 2 * pad) / (maxY - minY);
  const s = Math.min(sx, sy);
  return (lon, lat) => [
    pad + (lon - minX) * kx * s + (width - 2 * pad - (maxX - minX) * kx * s) / 2,
    height - (pad + (lat - minY) * s) - (height - 2 * pad - (maxY - minY) * s) / 2,
  ];
}

function pathFromGeometry(geom, project) {
  const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates;
  return polys
    .map((poly) => {
      const ring = poly[0]
        .map(([lon, lat]) => {
          const [x, y] = project(lon, lat);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");
      return `M${ring}Z`;
    })
    .join(" ");
}

async function main() {
  const [cantons, members, motions] = await Promise.all([
    loadJSON("data/cantons.geojson"),
    loadJSON("data/members.json"),
    loadJSON("data/motions.json"),
  ]);

  // group members by canton
  const byCanton = {};
  for (const m of members) {
    (byCanton[m.canton] = byCanton[m.canton] || []).push(m);
  }
  for (const k of Object.keys(byCanton)) {
    byCanton[k].sort((a, b) =>
      (STANCE_SCORE[b.stance] - STANCE_SCORE[a.stance]) || ((a.stance === "pending") - (b.stance === "pending")) || a.name.localeCompare(b.name)
    );
  }

  // aggregate score per canton
  const agg = {};
  for (const [canton, list] of Object.entries(byCanton)) {
    const score = list.reduce((s, m) => s + STANCE_SCORE[m.stance], 0) / list.length;
    agg[canton] = {
      score,
      counts: {
        proposer: list.filter((m) => m.stance === "proposer").length,
        signer: list.filter((m) => m.stance === "signer").length,
        neutral: list.filter((m) => m.stance === "neutral").length,
        pending: list.filter((m) => m.stance === "pending").length,
      },
      members: list,
    };
  }
  const maxScore = Math.max(...Object.values(agg).map((a) => a.score), 0.0001);

  // render map
  const svg = document.getElementById("map");
  const project = projectFn(cantons.features, 900, 620);
  const tooltip = document.getElementById("tooltip");
  const panelTitle = document.getElementById("panel-title");
  const panelBody = document.getElementById("panel-body");

  for (const f of cantons.features) {
    const abbr = f.properties.id;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathFromGeometry(f.geometry, project));
    path.setAttribute("fill", aggregateColor(agg[abbr]?.score || 0, maxScore));
    path.dataset.canton = abbr;
    path.dataset.name = f.properties.name;

    path.addEventListener("mousemove", (e) => {
      const rect = svg.getBoundingClientRect();
      tooltip.classList.remove("hidden");
      tooltip.style.left = `${e.clientX - rect.left}px`;
      tooltip.style.top = `${e.clientY - rect.top}px`;
      const a = agg[abbr];
      tooltip.textContent = a
        ? `${f.properties.name} (${abbr}) — ${a.counts.proposer} very good, ${a.counts.signer} good, ${a.counts.neutral} neutral, ${a.counts.pending} no position yet`
        : `${f.properties.name} (${abbr})`;
      showPanel(abbr, f.properties.name);
    });
    path.addEventListener("mouseleave", () => tooltip.classList.add("hidden"));
    path.addEventListener("click", () => showPanel(abbr, f.properties.name));

    svg.appendChild(path);
  }

  function showPanel(abbr, name) {
    document.querySelectorAll("#map path.active").forEach((p) => p.classList.remove("active"));
    const path = svg.querySelector(`path[data-canton="${abbr}"]`);
    if (path) path.classList.add("active");
    const a = agg[abbr];
    panelTitle.textContent = a ? `${name} (${abbr})` : `${name} (${abbr})`;
    if (!a) {
      panelBody.innerHTML = '<p class="muted">No parliamentarians from this canton.</p>';
      return;
    }
    const summary = `<p class="stance-summary">${a.members.length} parliamentarians:
      <b>${a.counts.proposer}</b> very good · <b>${a.counts.signer}</b> good · <b>${a.counts.neutral}</b> neutral · <b>${a.counts.pending}</b> no position yet</p>`;
    const items = a.members
      .map(
        (m) => `<li>
          <span class="dot ${STANCE_CLASS[m.stance]}" title="${STANCE_LABEL[m.stance]}"></span>
          <span>${m.firstName} ${m.lastName}</span>
          <span class="member-meta">${m.council} · ${m.party || m.faction || ""}${m.motions.length ? " · " + m.motions.join(", ") : ""}</span>
        </li>`
      )
      .join("");
    panelBody.innerHTML = summary + `<ul>${items}</ul>`;
  }

  // full A–Z list: always in the page, so the browser's Ctrl+F finds every name
  document.getElementById("member-list").innerHTML = [...members]
    .sort((a, b) => a.lastName.localeCompare(b.lastName, "de") || a.firstName.localeCompare(b.firstName, "de"))
    .map(
      (m) => `<li>
        <span class="dot ${STANCE_CLASS[m.stance]}"></span>
        <span>${m.firstName} <b>${m.lastName}</b> — <span class="stance stance-${m.stance}">${STANCE_LABEL[m.stance]}</span>
          <span class="member-meta">${m.council} · ${m.canton} · ${m.party || m.faction || ""}${m.motions.length ? " · " + m.motions.join(", ") : ""}</span>
        </span>
      </li>`
    )
    .join("");

  // motions section
  const motionList = document.getElementById("motion-list");
  motionList.innerHTML = motions
    .map((m) => {
      const author = m.roles.find((r) => r.type === "author");
      const cosigners = m.roles.filter((r) => r.type === "cosign");
      return `<div class="motion-card">
        <a href="https://www.parlament.ch/de/ratsbetrieb/suche-curia-vista/geschaeft?AffairId=${m.affairId}">${m.shortId}</a>
        — ${m.title}
        <span class="who">Proposed by <b>${author ? author.name : "?"}</b> · ${cosigners.length} co-signer${cosigners.length === 1 ? "" : "s"}</span>
        ${m.outcome ? `<span class="status">${m.outcome.label}</span>` : ""}
      </div>`;
    })
    .join("");
}

main().catch((e) => {
  document.getElementById("panel-body").innerHTML =
    `<p class="muted">Error loading data: ${e.message}</p>`;
  console.error(e);
});
