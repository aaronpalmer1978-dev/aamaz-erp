import { useState, type KeyboardEvent } from 'react'
import type { BusinessContext } from './AuthGate'
import OpeningStockDrafts from './OpeningStockDrafts'
import SyntheticStocktakes from './SyntheticStocktakes'
import './SyntheticInventoryWorkbench.css'

type View = 'opening' | 'stocktake'

export default function SyntheticInventoryWorkbench({ business, initialView = 'stocktake' }: { business: BusinessContext; initialView?: View }) {
  const [view, setView] = useState<View>(initialView)
  const [tenantId, setTenantId] = useState(business.id)
  const [role, setRole] = useState(business.role)
  const scopedBusiness = { ...business, id: tenantId, role }
  function handleTabKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const next: View = event.key === 'Home' || event.key === 'ArrowLeft' ? 'opening' : 'stocktake'
    setView(next)
    document.getElementById(next === 'opening' ? 'opening-stock-tab' : 'stocktake-tab')?.focus()
  }
  return <section className="synthetic-inventory-workbench" aria-labelledby="synthetic-inventory-workbench-title">
    <div className="synthetic-workbench-heading">
      <div>
        <p className="eyebrow">Inventory · local synthetic workspace</p>
        <h2 id="synthetic-inventory-workbench-title">Inventory draft workbench</h2>
        <p>Prepare opening quantities and stocktake counts in one place. Every draft here is local practice data and has no stock effect.</p>
      </div>
    </div>
    <div className="synthetic-workbench-tabs" role="tablist" aria-label="Inventory draft workflow" onKeyDown={handleTabKeyDown}>
      <button id="opening-stock-tab" type="button" role="tab" aria-selected={view === 'opening'} aria-controls="opening-stock-panel" tabIndex={view === 'opening' ? 0 : -1} onClick={() => setView('opening')}>Opening Stock</button>
      <button id="stocktake-tab" type="button" role="tab" aria-selected={view === 'stocktake'} aria-controls="stocktake-panel" tabIndex={view === 'stocktake' ? 0 : -1} onClick={() => setView('stocktake')}>Stocktakes &amp; Variances</button>
    </div>
    <div id="opening-stock-panel" role="tabpanel" aria-labelledby="opening-stock-tab" tabIndex={0} hidden={view !== 'opening'}><OpeningStockDrafts key={`${tenantId}:${role}`} business={scopedBusiness} onTenantChange={setTenantId} onRoleChange={setRole} /></div>
    <div id="stocktake-panel" role="tabpanel" aria-labelledby="stocktake-tab" tabIndex={0} hidden={view !== 'stocktake'}><SyntheticStocktakes key={`${tenantId}:${role}`} business={scopedBusiness} onTenantChange={setTenantId} onRoleChange={setRole} /></div>
  </section>
}
