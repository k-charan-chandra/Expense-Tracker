import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownRight,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Receipt,
  Scale,
  TrendingUp,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import api, { getApiError } from '../services/api'
import {
  BudgetAlertBanner,
  BudgetStatusBadge,
  EmptyState,
  LoadingState,
  StatCard,
  formatCurrency,
  getCurrentMonth,
} from '../components/UI'

const PIE_COLORS = ['#4f46e5', '#059669', '#e11d48', '#d97706', '#0284c7', '#7c3aed', '#0d9488', '#db2777']

export default function UserDashboardPage() {
  const [month, setMonth] = useState(getCurrentMonth())
  const [chartMode, setChartMode] = useState('bar')
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchSummary = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/dashboard/summary', { params: { month } })
      setSummary(data)
    } catch (err) {
      setError(getApiError(err, 'Failed to load dashboard summary'))
    } finally {
      setLoading(false)
    }
  }, [month])

  useEffect(() => {
    fetchSummary()
  }, [fetchSummary])

  return (
    <>
      <div className="card" style={{ padding: '14px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Monthly Overview</h2>
            <p className="card-subtitle">Real-time database summary for {month}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label htmlFor="dash-month" className="form-label" style={{ margin: 0 }}>
              Month:
            </label>
            <input
              id="dash-month"
              type="month"
              className="form-control"
              style={{ width: 170 }}
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="card">
          <LoadingState message="Loading dashboard data..." />
        </div>
      ) : error ? (
        <div className="alert-banner alert-danger">{error}</div>
      ) : summary ? (
        <>
          {summary.budget_alerts.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {summary.budget_alerts.map((alert) => (
                <BudgetAlertBanner key={alert.budget_id} alert={alert} />
              ))}
            </div>
          )}

          <div className="stats-grid">
            <StatCard
              label="Total Income"
              value={formatCurrency(summary.total_income)}
              icon={ArrowUpRight}
              iconBg="#ecfdf5"
              iconColor="#059669"
              valueColor="#059669"
            />
            <StatCard
              label="Total Expenses"
              value={formatCurrency(summary.total_expenses)}
              icon={ArrowDownRight}
              iconBg="#fff1f2"
              iconColor="#e11d48"
              valueColor="#e11d48"
            />
            <StatCard
              label="Remaining Balance"
              value={formatCurrency(summary.remaining_balance)}
              icon={Scale}
              iconBg="#eef2ff"
              iconColor="#4f46e5"
              valueColor={summary.remaining_balance >= 0 ? '#0f172a' : '#dc2626'}
            />
            <StatCard
              label="Total Monthly Budget"
              value={formatCurrency(summary.total_monthly_budget)}
              icon={PiggyBank}
              iconBg="#fffbeb"
              iconColor="#d97706"
            />
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Category-wise Expenses</div>
                  <div className="card-subtitle">Breakdown for {summary.month}</div>
                </div>
              </div>
              {summary.category_expenses.length === 0 ? (
                <EmptyState
                  icon={Receipt}
                  title="No expenses recorded"
                  description="Add an expense transaction for this month to view category distribution."
                />
              ) : (
                <div style={{ width: '100%', height: 290 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie
                        data={summary.category_expenses}
                        dataKey="total_amount"
                        nameKey="category_name"
                        cx="50%"
                        cy="50%"
                        outerRadius={95}
                        label={({ category_name, percentage }) => `${category_name} (${percentage}%)`}
                      >
                        {summary.category_expenses.map((entry, idx) => (
                          <Cell key={entry.category_id} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Monthly Spending Trends</div>
                  <div className="card-subtitle">6-month income vs expenses</div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${chartMode === 'bar' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setChartMode('bar')}
                  >
                    Bar
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${chartMode === 'line' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setChartMode('line')}
                  >
                    Line
                  </button>
                </div>
              </div>
              <div style={{ width: '100%', height: 290 }}>
                <ResponsiveContainer>
                  {chartMode === 'bar' ? (
                    <BarChart data={summary.monthly_trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis fontSize={12} />
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                      <Bar dataKey="income" name="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expenses" name="Expenses" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  ) : (
                    <LineChart data={summary.monthly_trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis fontSize={12} />
                      <Tooltip formatter={(v) => formatCurrency(v)} />
                      <Legend />
                      <Line type="monotone" dataKey="income" name="Income" stroke="#059669" strokeWidth={2.5} />
                      <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#e11d48" strokeWidth={2.5} />
                    </LineChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Recent Transactions</div>
                  <div className="card-subtitle">Latest activity in {summary.month}</div>
                </div>
                <Link to="/transactions" className="btn btn-secondary btn-sm">
                  View All
                </Link>
              </div>
              {summary.recent_transactions.length === 0 ? (
                <EmptyState
                  icon={TrendingUp}
                  title="No transactions yet"
                  description="Record your first income or expense for this month."
                  action={
                    <Link to="/transactions/new" className="btn btn-primary btn-sm">
                      <Plus size={15} /> Add Transaction
                    </Link>
                  }
                />
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Category</th>
                        <th>Note</th>
                        <th style={{ textAlign: 'right' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.recent_transactions.map((tx) => (
                        <tr key={tx.transaction_id}>
                          <td>{tx.date}</td>
                          <td>
                            <span className="badge badge-muted">{tx.category_name}</span>
                          </td>
                          <td style={{ color: 'var(--text-muted)' }}>{tx.note || '—'}</td>
                          <td
                            style={{
                              textAlign: 'right',
                              fontWeight: 700,
                              color: tx.type === 'income' ? 'var(--income)' : 'var(--expense)',
                            }}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatCurrency(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <div className="card-title">Budget Usage Indicators</div>
                  <div className="card-subtitle">Monthly limits & remaining amounts</div>
                </div>
                <Link to="/budgets" className="btn btn-secondary btn-sm">
                  Manage Budgets
                </Link>
              </div>
              {summary.budgets.length === 0 ? (
                <EmptyState
                  icon={PiggyBank}
                  title="No budgets configured"
                  description="Set monthly category budgets to monitor spending thresholds."
                  action={
                    <Link to="/budgets" className="btn btn-primary btn-sm">
                      Set Budget
                    </Link>
                  }
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {summary.budgets.map((b) => {
                    const barColor =
                      b.alert_status === 'exceeded'
                        ? 'var(--danger)'
                        : b.alert_status === 'warning'
                        ? 'var(--warning)'
                        : 'var(--income)'
                    return (
                      <div key={b.budget_id}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                          <div style={{ fontWeight: 600 }}>{b.category_name}</div>
                          <BudgetStatusBadge status={b.alert_status} />
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill"
                            style={{
                              width: `${Math.min(b.usage_percentage, 100)}%`,
                              background: barColor,
                            }}
                          />
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: '0.8rem',
                            color: 'var(--text-muted)',
                            marginTop: 5,
                          }}
                        >
                          <span>
                            Spent {formatCurrency(b.spent_amount)} / {formatCurrency(b.limit_amount)} ({b.usage_percentage}%)
                          </span>
                          <span>
                            {b.remaining_amount >= 0
                              ? `${formatCurrency(b.remaining_amount)} left`
                              : `${formatCurrency(Math.abs(b.remaining_amount))} over`}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </>
  )
}
