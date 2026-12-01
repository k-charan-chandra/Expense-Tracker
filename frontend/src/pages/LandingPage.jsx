import { Link } from 'react-router-dom'
import { ArrowRight, BarChart3, BellRing, FileSpreadsheet, ShieldCheck, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function LandingPage() {
  const { isAuthenticated, isAdmin } = useAuth()

  const features = [
    {
      icon: Wallet,
      title: 'Income & Expense Tracking',
      desc: 'Log daily income and expenses with categories, notes, and instant balance updates.',
    },
    {
      icon: BellRing,
      title: 'Smart Budget Alerts',
      desc: 'Set monthly category budgets and receive automatic 80% warnings and 100% exceeded alerts.',
    },
    {
      icon: BarChart3,
      title: 'Visual Financial Reports',
      desc: 'Analyze category spending and monthly cashflow trends with interactive charts.',
    },
    {
      icon: FileSpreadsheet,
      title: 'Search, Filter & CSV Export',
      desc: 'Filter records by type, category, date range, or amount and export clean CSV statements.',
    },
  ]

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #eef2ff 0%, #f8fafc 45%, #ffffff 100%)' }}>
      <header className="landing-nav">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, fontSize: '1.2rem' }}>
          <div className="brand-icon">
            <Wallet size={20} />
          </div>
          <span>FinLedger</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isAuthenticated ? (
            <Link to={isAdmin ? '/admin' : '/dashboard'} className="btn btn-primary">
              Go to Dashboard <ArrowRight size={16} />
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-secondary">
                Sign In
              </Link>
              <Link to="/register" className="btn btn-primary">
                Get Started
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="landing-hero">
        <div>
          <span className="badge badge-primary" style={{ marginBottom: 14 }}>
            <ShieldCheck size={14} /> Personal Expense & Budget Management
          </span>
          <h1
            style={{
              fontSize: 'clamp(2rem, 4vw, 3rem)',
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: '-0.03em',
              marginBottom: 16,
            }}
          >
            Take full control of your monthly spending and savings.
          </h1>
          <p style={{ fontSize: '1.05rem', color: '#475569', marginBottom: 26, maxWidth: 560 }}>
            Track every transaction, customize categories, set monthly spending limits with real-time alerts, and export reports — backed by a secure FastAPI and SQLite ledger.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to={isAuthenticated ? '/dashboard' : '/register'} className="btn btn-primary">
              {isAuthenticated ? 'Open Dashboard' : 'Create Free Account'} <ArrowRight size={16} />
            </Link>
            {!isAuthenticated && (
              <Link to="/login" className="btn btn-secondary">
                Sign In to Existing Account
              </Link>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: 24, boxShadow: 'var(--shadow-lg)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', marginBottom: 14 }}>
            WHY FINLEDGER
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div className="stat-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                  <Icon size={19} />
                </div>
                <div>
                  <div style={{ fontWeight: 700, marginBottom: 2 }}>{title}</div>
                  <div style={{ fontSize: '0.86rem', color: '#475569' }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
