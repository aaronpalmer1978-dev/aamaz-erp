import { useEffect, useState } from 'react'
import {
  Activity, BarChart3, BookOpen, Boxes, ChevronDown,
  ChevronRight, CircleDollarSign, ClipboardList,
  Factory, LayoutDashboard, LogOut, Menu, Package,
  Settings, ShoppingCart, Store, X
} from 'lucide-react'
import AuthGate, { type BusinessContext } from './components/AuthGate'
import BusinessSettings from './components/BusinessSettings'
import ProductCatalog from './components/ProductCatalog'
import SupplierDirectory from './components/SupplierDirectory'
import CustomerDirectory from './components/CustomerDirectory'
import BusinessAuditLog from './components/BusinessAuditLog'
import UsersPermissions from './components/UsersPermissions'
import StockControl from './components/StockControl'
import SyntheticInventoryWorkbench from './components/SyntheticInventoryWorkbench'
import SalesOrders from './components/SalesOrders'
import ProductRecipes from './components/ProductRecipes'
import AccountingDrafts from './components/AccountingDrafts'
import SupplierProductCatalog from './components/SupplierProductCatalog'
import StockBarcodeLabels from './components/StockBarcodeLabels'
import BusinessRates from './components/BusinessRates'
import ProductionPlanDrafts from './components/ProductionPlanDrafts'
import ProcurementPlanDrafts from './components/ProcurementPlanDrafts'
import ProductCosting from './components/ProductCosting'
import MarketPOS from './components/MarketPOS'
import MarketReconciliation from './components/MarketReconciliation'
import ServicesCatalog from './components/ServicesCatalog'
import './App.css'

const demoMode = import.meta.env.VITE_DEMO_MODE === 'true'

const sections = [
  { name: 'Dashboard', icon: LayoutDashboard, items: ['Business Overview', 'Operations Overview'] },
  { name: 'Sales & Markets', icon: ShoppingCart, items: ['Customers', 'Customer Orders', 'Services Catalog', 'Market POS', 'Invoices & Payments', 'Market Reconciliation'] },
  { name: 'Production', icon: Factory, items: ['Production Schedule', 'Print Queue', 'Printer Management', 'Maintenance'] },
  { name: 'Inventory & Products', icon: Package, items: ['Products & SKUs', 'Print Stock Barcodes', 'Components & BOMs', 'Stock Control', ...(demoMode ? ['Inventory Draft Workbench'] : []), 'Procurement Planning', 'Product Costing'] },
  { name: 'Finance & Accounting', icon: CircleDollarSign, items: ['Suppliers', 'Supplier Product Catalog', 'Expenses & Purchases', 'Bank Reconciliation', 'General Ledger', 'GST & BAS', 'Financial Reports'] },
  { name: 'Business Intelligence', icon: BarChart3, items: ['Sales Trending', 'Demand Forecasting', 'Social Intelligence'] },
  { name: 'Administration', icon: Settings, items: ['Users & Permissions', 'Business Settings', 'Rates & Assumptions', 'Audit Logs', 'Data Import & Export'] },
]

type Health = { status: string; application: string; version: string }
type DashboardProps = { business: BusinessContext; logout: () => Promise<void> }
function Dashboard({ business, logout }: DashboardProps) {
  const [expanded, setExpanded] = useState(demoMode ? 'Inventory & Products' : 'Dashboard')
  const [page, setPage] = useState(demoMode ? 'Inventory Draft Workbench' : 'Business Overview')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [health, setHealth] = useState<Health | null>(demoMode
    ? { status: 'demo', application: 'AAMAZ ERP', version: 'demo' }
    : null)
  const [connection, setConnection] = useState(demoMode ? 'Demo' : 'Checking')

  useEffect(() => {
    if (demoMode) return
    let active = true
    async function checkHealth() {
      try {
        const response = await fetch('http://127.0.0.1:8000/api/health')
        if (!response.ok) throw new Error('Backend unavailable')
        const data: Health = await response.json()
        if (active) {
          setHealth(data)
          setConnection(data.status === 'ok' ? 'Online' : 'Error')
        }
      } catch {
        if (active) { setHealth(null); setConnection('Offline') }
      }
    }
    void checkHealth()
    const interval = window.setInterval(checkHealth, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [])

  const cards = [
    { label: 'Sales & Markets', description: 'Orders, market sales and invoices', icon: Store, section: 'Sales & Markets' },
    { label: 'Production', description: 'Print queue and printer scheduling', icon: Factory, section: 'Production' },
    { label: 'Inventory', description: 'Products, stock and manufacturing BOMs', icon: Boxes, section: 'Inventory & Products' },
    { label: 'Accounting', description: 'Expenses, general ledger and GST', icon: BookOpen, section: 'Finance & Accounting' },
    { label: 'Intelligence', description: 'Sales trends and demand forecasting', icon: Activity, section: 'Business Intelligence' },
    { label: 'Administration', description: 'Business configuration and audit logs', icon: ClipboardList, section: 'Administration' },
  ]

  function navigate(section: string, destination: string) {
    setExpanded(section)
    setPage(destination)
    setMobileOpen(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">A</div>
          <div><strong>AAMAZ ERP</strong><small>Business Management Platform</small></div>
          <button className="mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={20} /></button>
        </div>
        <nav className="navigation" aria-label="Main navigation">
          {sections.map(section => {
            const Icon = section.icon
            const isExpanded = expanded === section.name
            const items = section.items.filter(item => !['Suppliers', 'Supplier Product Catalog', 'Procurement Planning', 'Customers', 'Audit Logs'].includes(item) || business.role === 'owner')
            return (
              <div className="nav-section" key={section.name}>
                <button className={`nav-heading ${isExpanded ? 'selected' : ''}`} onClick={() => setExpanded(isExpanded ? '' : section.name)} aria-expanded={isExpanded}>
                  <Icon size={19} /><span>{section.name}</span>{isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </button>
                {isExpanded && <div className="nav-items">{items.map(item => (
                  <button key={item} className={`nav-item ${page === item ? 'active' : ''}`} onClick={() => navigate(section.name, item)}>{item}</button>
                ))}</div>}
              </div>
            )
          })}
        </nav>
        <div className="sidebar-footer"><span className={`status-dot ${connection.toLowerCase()}`} />API: {connection}<small>Development v{health?.version ?? '0.1.8'}</small></div>
      </aside>
      {mobileOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <main className="main-content">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu size={23} /></button>
          <div className="topbar-title">{business.name}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginLeft: 'auto', flexWrap: 'wrap' }}>
            <div className="environment-label">{demoMode ? 'Synthetic Demo' : 'Development Environment'}</div>
            <span style={{ fontSize: '12px', color: '#64748b' }}>{business.role}</span>
            <button onClick={() => void logout().catch(console.error)} title={`Sign out ${business.email}`} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 12px', background: '#e8f1f8', border: '1px solid #cbdde9', borderRadius: '7px', color: '#174b72', cursor: 'pointer' }}><LogOut size={16} />Sign out</button>
          </div>
        </header>
        <div className="page-content">
          {demoMode && <div className="demo-banner" role="note"><strong>Local synthetic demo</strong><span>Sample values only. This preview is disconnected from Supabase and does not save real business data.</span></div>}
          <div className="page-heading"><div><p className="eyebrow">AAMAZ ERP / {expanded}</p><h1>{page}</h1><p className="subtitle">Custom business management and accounting platform</p></div></div>
          {page === 'Business Overview' ? (
            <>
              <div className="welcome-panel"><div><span className="panel-tag">MILESTONE 1.8</span><h2>Welcome to AAMAZ ERP</h2><p>Your business workspace is connected to Supabase Authentication. Operational modules will be developed and connected in stages.</p></div><LayoutDashboard size={54} /></div>
              <h2 className="section-title">Business Modules</h2>
              <div className="module-grid">{cards.map(card => {
                const Icon = card.icon
                const target = sections.find(s => s.name === card.section)
                return <button className="module-card" key={card.label} onClick={() => navigate(card.section, target?.items[0] ?? card.label)}><div className="module-icon"><Icon size={24} /></div><strong>{card.label}</strong><p>{card.description}</p><span className="module-link">View module<ChevronRight size={15} /></span></button>
              })}</div>
            </>
          ) : page === 'Business Settings' ? (
            <BusinessSettings business={business} />
          ) : page === 'Rates & Assumptions' ? (
            <BusinessRates key={business.id} business={business} />
          ) : page === 'Production Schedule' ? (
            <ProductionPlanDrafts key={business.id} business={business} />
          ) : page === 'Users & Permissions' ? (
            <UsersPermissions business={business} />
          ) : page === 'Products & SKUs' ? (
            <ProductCatalog key={business.id} business={business} />
          ) : page === 'Print Stock Barcodes' ? (
            <StockBarcodeLabels key={business.id} business={business} />
          ) : page === 'Components & BOMs' ? (
            <ProductRecipes key={business.id} business={business} />
          ) : page === 'Stock Control' ? (
            <StockControl key={business.id} business={business} />
          ) : page === 'Inventory Draft Workbench' && demoMode ? (
            <SyntheticInventoryWorkbench key={`${business.id}:${page}`} business={business} initialView="stocktake" />
          ) : page === 'Procurement Planning' ? (
            <ProcurementPlanDrafts key={business.id} business={business} />
          ) : page === 'Product Costing' ? (
            <ProductCosting key={business.id} business={business} />
          ) : page === 'Customer Orders' ? (
            <SalesOrders key={business.id} business={business} />
          ) : page === 'Services Catalog' ? (
            <ServicesCatalog key={business.id} business={business} />
          ) : page === 'Market POS' ? (
            <MarketPOS key={business.id} business={business} />
          ) : page === 'Market Reconciliation' ? (
            <MarketReconciliation key={business.id} business={business} />
          ) : page === 'Suppliers' ? (
            <SupplierDirectory key={business.id} business={business} />
          ) : page === 'Supplier Product Catalog' ? (
            <SupplierProductCatalog key={business.id} business={business} />
          ) : page === 'General Ledger' ? (
            <AccountingDrafts key={business.id} business={business} />
          ) : page === 'Customers' ? (
            <CustomerDirectory key={business.id} business={business} />
          ) : page === 'Audit Logs' ? (
            <BusinessAuditLog key={business.id} business={business} />
          ) : (
            <div className="placeholder-panel"><div className="placeholder-icon"><Package size={30} /></div><h2>{page}</h2><p>This module is planned for a future development milestone. No live business data is connected.</p><span className="planned-label">Not yet implemented</span></div>
          )}
          <div className="system-panel"><div><h2>System Connection</h2><p>FastAPI backend health monitoring</p></div><div className="connection-details"><span className={`connection-badge ${connection.toLowerCase()}`}>{connection}</span><span>API Version: {health?.version ?? 'Unavailable'}</span></div></div>
          <footer className="app-footer">AAMAZ ERP — Private Development Build</footer>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  return <AuthGate>{(business, logout) => <Dashboard business={business} logout={logout} />}</AuthGate>
}
