// fish-summary.jsx — Navigation "Fish Summary" sub-tab: per-tank biology for the active department
// (population, avg weight, size CV, biomass, density, feed, FCR, SGR) + department KPIs + size distribution.

// O₂ status: only from a standing alarm on the tank O₂ tag (shared with tank.jsx)
function fsO2Status(o2, t) {
  return window.o2Status ? window.o2Status(o2, t) : "ok";   // alarm-driven, see tank.jsx
}

// deterministic per-tank biology (aligned with feeding.jsx / reports.jsx scale: small post-smolt)
// Growth and feed figures per tank; population, average weight, biomass, volume, O₂ and the
// deactivated state come from the Fish tank record (TANK_PANELS, tank.jsx, itself read from the
// feeding register), so this page shows the same figures as Fish tank and Fish feeding.
const FS_GROWTH = [
  { n: 1, cv: 11.2, feed: 8.8, fcr: 0.90, sgr: 6.4 },
  { n: 2, cv: 9.4, feed: 20.4, fcr: 0.88, sgr: 5.1 },
  { n: 3, cv: 9.8, feed: 19.4, fcr: 0.89, sgr: 5.0 },
  { n: 4, cv: 0, feed: 0, fcr: 0, sgr: 0 },
  { n: 5, cv: 13.6, feed: 15.2, fcr: 0.93, sgr: 5.6 },
  { n: 6, cv: 10.1, feed: 17.6, fcr: 0.89, sgr: 5.3 },
  { n: 7, cv: 11.7, feed: 12.1, fcr: 0.90, sgr: 6.0 },
  { n: 8, cv: 8.9, feed: 22.0, fcr: 0.87, sgr: 4.9 },
];
const FS_TANKS = (window.TANK_PANELS || []).map((t) => ({ ...(FS_GROWTH.find((g) => g.n === t.n) || { cv: 0, feed: 0, fcr: 0, sgr: 0 }),
  n: t.n, tag: t.tag, pop: t.population, avgW: t.avgWt, bio: t.biomass, vol: t.volume, o2: t.o2, active: t.active, o2sp: t.o2sp, emgLimit: t.emgLimit }));
function fsBiomass(t) { return t.bio != null ? t.bio : t.pop * t.avgW / 1000; }   // kg
function fsDensity(t) { return fsBiomass(t) / t.vol; }            // kg/m³

// size-distribution histogram (department, deterministic bell over weight bins)
const FS_BINS = ["0–1", "1–2", "2–3", "3–4", "4–5", "5–6", "6+"];
const FS_DIST = [4, 13, 27, 31, 16, 7, 2]; // % of population per weight bin (g)

function FsKpiRow({ tanks }) {
  const totBio = tanks.reduce((s, t) => s + fsBiomass(t), 0);
  const totPop = tanks.reduce((s, t) => s + t.pop, 0);
  const avgW = totBio * 1000 / totPop;
  const avgDens = tanks.reduce((s, t) => s + (t.active ? fsDensity(t) : 0), 0) / (tanks.filter((t) => t.active).length || 1);
  return (
    <div className="kpi-row" style={{ marginBottom: 16 }}>
      <KpiCard label="Total biomass" value={(totBio / 1000).toFixed(1)} unit="t" delta="+1.2 · 24 h" deltaDir="flat" icon="fish" />
      <KpiCard label="Population" value={totPop.toLocaleString("nb-NO")} delta="−312 · 24 h" deltaDir="flat" icon="hash" />
      <KpiCard label="Avg weight" value={avgW.toFixed(2)} unit="g" delta="+0.06 · 24 h" deltaDir="flat" icon="scale" />
      <KpiCard label="Avg density" value={avgDens.toFixed(2)} unit="kg/m³" delta="+0.04 · 24 h" deltaDir="flat" icon="layers" />
    </div>
  );
}

function FsTable({ tanks }) {
  const totPop = tanks.reduce((s, t) => s + t.pop, 0);
  const totBio = tanks.reduce((s, t) => s + fsBiomass(t), 0);
  const totFeed = tanks.reduce((s, t) => s + t.feed, 0);
  const avgFcr = tanks.reduce((s, t) => s + (t.active ? t.fcr : 0), 0) / (tanks.filter((t) => t.active).length || 1);
  const avgSgr = tanks.reduce((s, t) => s + (t.active ? t.sgr : 0), 0) / (tanks.filter((t) => t.active).length || 1);
  const avgDens = tanks.reduce((s, t) => s + (t.active ? fsDensity(t) : 0), 0) / (tanks.filter((t) => t.active).length || 1);
  return (
    <table className="tbl fs-tbl">
      <thead>
        <tr>
          <th>Tank</th>
          <th className="num">Population</th>
          <th className="num">Avg wt (g)</th>
          <th className="num">Size CV</th>
          <th className="num">Biomass (kg)</th>
          <th className="num">Density (kg/m³)</th>
          <th className="num">Feed 24 h (kg)</th>
          <th className="num">FCR</th>
          <th className="num">SGR (%/d)</th>
          <th className="num">O₂ sat</th>
        </tr>
      </thead>
      <tbody>
        {tanks.map((t) => {
          const st = fsO2Status(t.o2, t);
          const o2col = st === "critical" ? "var(--critical-text)" : st === "high" ? "var(--warning-text)" : "var(--slate-600)";
          return (
            <tr key={t.n}>
              <td className="lbl">
                <span className="fs-tank"><Dot level={st} size={8} /> <span className="td-strong">Tank {t.n}</span> <span className="tag fs-tag">{t.tag}</span></span>
              </td>
              <td className="num">{t.pop.toLocaleString("nb-NO")}</td>
              <td className="num">{t.avgW.toFixed(2)}</td>
              <td className="num">{t.active ? t.cv.toFixed(1) + " %" : "—"}</td>
              <td className="num td-strong">{Math.round(fsBiomass(t)).toLocaleString("nb-NO")}</td>
              <td className="num">{fsDensity(t).toFixed(2)}</td>
              <td className="num">{t.feed.toFixed(1)}</td>
              <td className="num">{t.active ? t.fcr.toFixed(2) : "—"}</td>
              <td className="num">{t.active ? t.sgr.toFixed(1) : "—"}</td>
              <td className="num" style={t.active ? { color: o2col, fontWeight: 700 } : null}>{t.active ? t.o2.toFixed(1) + " %" : "—"}</td>
            </tr>
          );
        })}
        <tr className="calc">
          <td className="lbl td-strong">Department</td>
          <td className="num td-strong">{totPop.toLocaleString("nb-NO")}</td>
          <td className="num">—</td>
          <td className="num">—</td>
          <td className="num td-strong">{Math.round(totBio).toLocaleString("nb-NO")}</td>
          <td className="num">{avgDens.toFixed(2)}</td>
          <td className="num td-strong">{totFeed.toFixed(1)}</td>
          <td className="num">{avgFcr.toFixed(2)}</td>
          <td className="num">{avgSgr.toFixed(1)}</td>
          <td className="num">—</td>
        </tr>
      </tbody>
    </table>
  );
}

function FsDistribution() {
  const max = Math.max(...FS_DIST);
  return (
    <div className="card fs-dist">
      <div className="card-head">
        <div className="card-head-l"><Icon name="bar-chart-2" size={16} color="var(--slate-600)" /><span className="card-title">Size distribution</span></div>
        <span className="caption">by weight · g</span>
      </div>
      <div className="fs-dist-body">
        <div className="fs-bars">
          {FS_DIST.map((v, i) => (
            <div className="fs-bar-col" key={i}>
              <span className="fs-bar-val data">{v}%</span>
              <div className="fs-bar-track"><div className="fs-bar-fill" style={{ height: (v / max * 100) + "%" }} /></div>
              <span className="fs-bar-lbl">{FS_BINS[i]}</span>
            </div>
          ))}
        </div>
        <div className="fs-dist-foot">
          <div className="fs-stat"><span className="fs-stat-l">Median weight</span><span className="data fs-stat-v">3.1 <span className="u">g</span></span></div>
          <div className="fs-stat"><span className="fs-stat-l">Population CV</span><span className="data fs-stat-v">10.8 <span className="u">%</span></span></div>
          <div className="fs-stat"><span className="fs-stat-l">Grading readiness</span><span className="badge" style={{ background: "var(--warning-bg)", color: "var(--warning-text)" }}>HOLD</span></div>
        </div>
      </div>
    </div>
  );
}

function FishSummaryView() {
  const { dept } = useCtx();
  const totBio = FS_TANKS.reduce((s, t) => s + fsBiomass(t), 0);
  return (
    <AppShell active="navigation" title="Fish Summary" statusLevel="high">
      <div className="pagehead">
        <div className="pagehead-row">
          <div>
            <p className="pagehead-sub">{FS_TANKS.length} tanks · {(totBio / 1000).toFixed(1)} t biomass</p>
          </div>
          <div className="pagehead-right"><DeptTabs active="Fish Summary" /></div>
        </div>
      </div>
      <div className="tank-toolbar">
        <ExportMenu name="fish summary" />
        <button className="btn btn-secondary"><Icon name="file-text" size={16} /> Fish report</button>
      </div>

      <FsKpiRow tanks={FS_TANKS} />

      <div className="fs-stack">
        <div className="card">
          <div className="card-head">
            <div className="card-head-l"><Icon name="fish" size={16} color="var(--slate-600)" /><span className="card-title">Biology by tank · {dept.name}</span></div>
            <span className="caption">live · 01 Jun, 13:53</span>
          </div>
          <div className="fs-tbl-scroll">
            <FsTable tanks={FS_TANKS} />
          </div>
        </div>
        <FsDistribution />
      </div>
    </AppShell>
  );
}

window.FishSummaryView = FishSummaryView;
