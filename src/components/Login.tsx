// 登录页：示例账号一键体验 + 学号密码校验。凭据只在本地校验，不落盘。
import { useState } from 'react'
import type { User } from '../types'
import { verifyDemoAccount } from '../data/seed'

export function Login({ users, onLogin }: { users: User[]; onLogin: (user: User) => void }) {
  const [studentId, setStudentId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function signIn(id: string, pwd: string) {
    const trimmed = id.trim()
    if (!trimmed || !pwd) {
      setError('请先填学号和密码。想直接体验，点下面的示例账号。')
      return
    }
    const user = users.find((candidate) => candidate.studentId === trimmed)
    if (!user) {
      setError('没找到这个学号，可以点下面的示例账号直接进入。')
      return
    }
    if (!verifyDemoAccount(trimmed, pwd)) {
      setError('密码不对，示例账号的密码都是 demo123。')
      return
    }
    setError('')
    onLogin(user)
  }

  return (
    <main className="login-page">
      <section className="login-card reveal in">
        <div className="login-intro">
          <img className="login-logo" src="./logo.png" alt="拾光 · 校园失物招领" />
          <span className="brand-tag">CAMPUS LOST &amp; FOUND · 校园失物招领</span>
          <p>丢东西的时候，最怕没人回应。说一句话，拍一张照，我帮你在校园里找找看。</p>
        </div>
        <div className="login-form">
          <form onSubmit={(event) => { event.preventDefault(); signIn(studentId, password) }}>
            <div className="field">
              <label htmlFor="student-id">学号</label>
              <input id="student-id" value={studentId} onChange={(event) => setStudentId(event.target.value)} placeholder="2022140101" autoComplete="username" />
            </div>
            <div className="field">
              <label htmlFor="password">密码</label>
              <input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="demo123" autoComplete="current-password" />
            </div>
            {error ? <p className="login-error" role="alert">{error}</p> : null}
            <button className="btn btn-primary btn-block" type="submit">登录</button>
          </form>
          <p className="field-hint">示例账号（密码均为 demo123），点击直接体验：</p>
          <div className="demo-accounts">
            {users.map((user) => (
              <button className="demo-account" key={user.id} onClick={() => onLogin(user)}>
                <span>{user.name} · {user.college}</span>
                <small>{user.studentId}</small>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}
