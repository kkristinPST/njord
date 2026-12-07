// systems-a.jsx — shared HpCard (the old Pump Sump and Energy Plant screens moved out)
// Each = process mimic (shared scada primitives) + tabbed parameter panel.
// (Water Treatment moved to its own faithful mimic: screens/water-treatment.jsx)

// The legacy Pump Sump screen that lived here (older symbol set, masked only by load order) is
// deleted: screens/pump-sump.jsx is the Pump Sump.

/* ─────────── heat-pump card (shared: also used by heat-pumps.jsx) ─────────── */
function HpCard({ name, status, rows }) {
  return (
    <div className="card hpc">
      <div className="hpc-head">
        <span className="hpc-name">{name}</span>
        <Dot level={status} size={9} />
      </div>
      {rows.map((r, i) => (
        <div className="param-row" key={i}>
          <span className="pl">{r[0]}</span>
          <span className="pv">{r[1]}</span>
        </div>
      ))}
    </div>
  );
}
// EnergyPlantScreen moved to screens/energy-plant-mimic.jsx (faithful glycol heat-pump
// mimic, RAS-mimic style). HpCard stays here (shared with heat-pumps.jsx).

Object.assign(window, { HpCard });
