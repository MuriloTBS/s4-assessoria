import { useEffect, useState } from 'react'
import { Eye, Users } from 'lucide-react'
import Card from '@/components/ui/Card'

type DayStat = { date: string; visits: number; unique: number }
type Stats = { days: DayStat[]; total: number }

function dayLabel(date: string) {
  return new Date(date + 'T12:00:00')
    .toLocaleDateString('pt-BR', { weekday: 'short' })
    .replace('.', '')
}

export default function LandingStats() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    fetch('/api/health?action=stats')
      .then(r => r.json())
      .then((d: Stats) => setStats(d))
      .catch(() => {})
  }, [])

  if (!stats) return null

  const maxVisits = Math.max(...stats.days.map(d => d.visits), 1)
  const totalUnique7d = stats.days.reduce((acc, d) => acc + d.unique, 0)
  const today = new Date().toISOString().slice(0, 10)

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-white">Acessos à Landing Page</h2>
        <span className="text-xs text-[#8a9bb0]">últimos 7 dias</span>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="px-3 py-3 rounded-xl bg-[#0D1B2A]">
          <div className="flex items-center gap-1.5 mb-1">
            <Eye size={12} className="text-blue-400" />
            <span className="text-xs text-[#8a9bb0]">Total acumulado</span>
          </div>
          <p className="text-xl font-bold text-white">{stats.total.toLocaleString('pt-BR')}</p>
        </div>
        <div className="px-3 py-3 rounded-xl bg-[#0D1B2A]">
          <div className="flex items-center gap-1.5 mb-1">
            <Users size={12} className="text-teal-400" />
            <span className="text-xs text-[#8a9bb0]">Únicos (7 dias)</span>
          </div>
          <p className="text-xl font-bold text-white">{totalUnique7d.toLocaleString('pt-BR')}</p>
        </div>
      </div>

      <div className="flex items-end gap-1.5 h-20 mb-2">
        {stats.days.map(d => {
          const barH = Math.max((d.visits / maxVisits) * 80, d.visits > 0 ? 4 : 0)
          const isToday = d.date === today
          return (
            <div key={d.date} className="flex-1 flex flex-col justify-end">
              <div
                className={`w-full rounded-t transition-all ${isToday ? 'bg-blue-400' : 'bg-blue-600/60'}`}
                style={{ height: `${barH}px` }}
                title={`${d.visits} visitas · ${d.unique} únicos`}
              />
            </div>
          )
        })}
      </div>

      <div className="flex gap-1.5">
        {stats.days.map(d => {
          const isToday = d.date === today
          return (
            <div key={d.date} className="flex-1 text-center">
              <p className={`text-[10px] ${isToday ? 'text-blue-400 font-semibold' : 'text-[#8a9bb0]'}`}>
                {dayLabel(d.date)}
              </p>
              <p className="text-[10px] text-[#8a9bb0] font-mono">{d.visits}</p>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
