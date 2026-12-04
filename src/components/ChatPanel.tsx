// 对话面板：只负责渲染与输入，状态机逻辑在 engine/dialog.ts。
import { useEffect, useRef, useState } from 'react'
import type { ChatMessage } from '../types'
import { Icon, ImageUploader, MatchCard } from './ui'

interface Props {
  messages: ChatMessage[]
  image: string | null
  onImageChange: (next: string | null) => void
  onSend: (text: string, image: string | null) => void
  busy: boolean
  onOpenItem: (itemId: string) => void
}

export function ChatPanel({ messages, image, onImageChange, onSend, busy, onOpenItem }: Props) {
  const [draft, setDraft] = useState('')
  const logRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = logRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, busy])

  function send(text: string) {
    const value = text.trim()
    if (!value && !image) return
    onSend(value, image)
    setDraft('')
    onImageChange(null)
  }

  return (
    <section className="chat-panel" aria-label="智能助手对话">
      <div className="chat-log" ref={logRef}>
        {messages.map((message) => (
          <div className={`msg ${message.role === 'user' ? 'msg-user' : ''} ${message.tone === 'warn' ? 'msg-warn' : ''} ${message.tone === 'success' ? 'msg-success' : ''}`} key={message.id}>
            <span className="msg-meta">{message.role === 'user' ? '我' : <Icon name="spark" size={14} />}</span>
            <div className="msg-bubble">
              <div>{message.text}</div>
              {message.matches && message.matches.length > 0 ? (
                <div className="match-list" style={{ marginTop: 12 }}>
                  {message.matches.map((match) => (
                    <MatchCard key={match.item.id} match={match} onOpen={onOpenItem} compact />
                  ))}
                </div>
              ) : null}
              {message.options && message.options.length > 0 ? (
                <div className="quick-options">
                  {message.options.map((option) => (
                    <button className="chip" key={option} onClick={() => send(option)} disabled={busy}>{option}</button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ))}
        {busy ? <div className="msg"><span className="msg-meta"><Icon name="spark" size={14} /></span><div className="msg-bubble">正在比对文字和图片…</div></div> : null}
      </div>
      <div className="chat-compose">
        <ImageUploader value={image ?? ''} onChange={onImageChange} />
        <div className="compose-row">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                send(draft)
              }
            }}
            placeholder="说说你丢了什么，或捡到了什么…"
            aria-label="输入消息"
          />
          <button className="btn btn-primary" onClick={() => send(draft)} disabled={busy || (!draft.trim() && !image)}>发送</button>
        </div>
      </div>
    </section>
  )
}
