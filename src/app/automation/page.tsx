'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

interface ScheduleItem {
  time: string // format HH:mm
}

export default function AutomationPage() {
  const router = useRouter()
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [showAddForm, setShowAddForm] = useState(false)
  const [newTime, setNewTime] = useState('')

  const [prepareMinutes, setPrepareMinutes] = useState<number>(0)
  const [titleTemplate, setTitleTemplate] = useState('{name}, Nego dan Bergaransi')
  const [fbCookies, setFbCookies] = useState('')

  // Load settings from API
  useEffect(() => {
    fetch('/api/automation/settings')
      .then(r => r.json())
      .then(data => {
        setSchedule(data.schedule ?? [])
        setPrepareMinutes(data.prepare_minutes ?? 0)
        setTitleTemplate(data.title_template ?? '{name}, Nego dan Bergaransi')
        setFbCookies(data.fb_cookies ?? '')
      })
  }, [])

  const handleAddSchedule = async () => {
    if (!newTime) return
    const updated = [...schedule, { time: newTime }]
    await fetch('/api/automation/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schedule: updated,
        prepare_minutes: prepareMinutes,
        title_template: titleTemplate,
        fb_cookies: fbCookies,
      }),
    })
    setSchedule(updated)
    setNewTime('')
    setShowAddForm(false)
  }

  const handleCancelAdd = () => {
    setNewTime('')
    setShowAddForm(false)
  }

  const handleSaveSettings = async () => {
    await fetch('/api/automation/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        schedule,
        prepare_minutes: prepareMinutes,
        title_template: titleTemplate,
        fb_cookies: fbCookies,
      }),
    })
    router.refresh()
  }

  return (
    <div className="p-4">
      <h1 className="text-2xl font-bold mb-4">Pengaturan Bot Automation</h1>

      {/* Jadwal */}
      <section className="mb-6">
        <h2 className="text-xl font-semibold mb-2">Jadwal Posting</h2>
        <ul className="list-disc pl-5 mb-2">
          {schedule.map((s, i) => (
            <li key={i}>{s.time}</li>
          ))}
        </ul>

        {showAddForm ? (
          <div className="flex items-center space-x-2 mb-2">
            <input
              type="time"
              value={newTime}
              onChange={e => setNewTime(e.target.value)}
              className="border rounded px-2 py-1"
            />
            <button
              onClick={handleAddSchedule}
              className="bg-blue-600 text-white px-3 py-1 rounded"
            >
              Tambahkan
            </button>
            <button
              onClick={handleCancelAdd}
              className="bg-gray-400 text-white px-3 py-1 rounded"
            >
              Batal
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowAddForm(true)}
            className="bg-green-600 text-white px-3 py-1 rounded"
          >
            + Tambah Jadwal
          </button>
        )}
      </section>

      {/* Persiapan sebelum posting */}
      <section className="mb-6">
        <h2 className="text-xl font-semibold mb-2">Persiapan sebelum posting (menit)</h2>
        <select
          value={prepareMinutes}
          onChange={e => setPrepareMinutes(parseInt(e.target.value, 10))}
          className="border rounded px-2 py-1"
        >
          {[0, 5, 10, 15, 30, 60].map(v => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </section>

      {/* Template judul Marketplace */}
      <section className="mb-6">
        <h2 className="text-xl font-semibold mb-2">Template Judul Marketplace</h2>
        <input
          type="text"
          value={titleTemplate}
          onChange={e => setTitleTemplate(e.target.value)}
          className="border rounded w-full px-2 py-1"
        />
      </section>

      {/* Cookies Facebook */}
      <section className="mb-6">
        <h2 className="text-xl font-semibold mb-2">Cookies Akun Facebook (JSON)</h2>
        <textarea
          value={fbCookies}
          onChange={e => setFbCookies(e.target.value)}
          rows={4}
          className="border rounded w-full px-2 py-1"
          placeholder='{"c_user":"...","xs":"..."}'
        />
      </section>

      <button
        onClick={handleSaveSettings}
        className="bg-indigo-600 text-white px-4 py-2 rounded"
      >
        Simpan Pengaturan
      </button>
    </div>
  )
}