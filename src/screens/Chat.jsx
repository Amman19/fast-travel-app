// S-08 AI Chatbot. The conversation is kept for the session (sessionStorage).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../icons.jsx';
import { BottomNav, Button, TopBar } from '../components.jsx';
import { askBot } from '../api.js';

const SUGGESTIONS = ['When does my bus arrive?', 'Which bus goes to FAST Campus?', 'When is the evening bus to Peoples Colony?', 'Who drives Bus 12?'];
const KEY = 'fast-travel:chat';

export default function Chat() {
  const nav = useNavigate();
  const [msgs, setMsgs] = useState(() => JSON.parse(sessionStorage.getItem(KEY) || '[]'));
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const end = useRef(null);

  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(msgs.filter((m) => m.from !== 'error')));
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs, typing]);

  const ask = async (q, retry = false) => {
    const question = q.trim();
    if (!question || typing) return;
    setMsgs((m) => (retry ? m.filter((x) => x.from !== 'error') : [...m, { from: 'me', text: question }]));
    setText('');
    setTyping(true);
    try {
      const a = await askBot(question);
      setMsgs((m) => [...m, { from: 'bot', ...a }]);
    } catch {
      setMsgs((m) => [...m, { from: 'error', question }]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <>
      <TopBar title="AI Chatbot" />
      <main className="chat" aria-live="polite">
        <div className="bubble bot">Hi! I can help with bus numbers, stops, morning and evening times, and drivers. What would you like to know?</div>
        {msgs.length === 0 && (
          <>
            <p className="caption">Try one of these:</p>
            <div className="suggest">
              {SUGGESTIONS.map((s) => <button key={s} onClick={() => ask(s)}>{s}</button>)}
            </div>
          </>
        )}
        {msgs.map((m, i) => {
          if (m.from === 'me') return <div key={i} className="bubble me">{m.text}</div>;
          if (m.from === 'error') return (
            <div key={i} className="stack" style={{ alignSelf: 'stretch' }}>
              <div className="bubble bot error" role="alert"><Icon name="error" size={20} />Sorry, I couldn’t get an answer. Check your connection and try again.</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button className="small" onClick={() => ask(m.question, true)}>Try again</Button>
                <Button kind="text" onClick={() => nav('/home')}>Go to Home</Button>
              </div>
            </div>
          );
          return (
            <div key={i} className="stack" style={{ alignSelf: 'stretch' }}>
              <div className="bubble bot">{m.text}</div>
              {m.bus && <Button kind="secondary" onClick={() => nav(`/bus/${m.bus}/map`)}>View Route</Button>}
              {m.link && <Button kind="secondary" onClick={() => nav(m.link.to)}>{m.link.label}</Button>}
            </div>
          );
        })}
        {typing && <div className="bubble bot" role="status">Bot is typing<span className="dots" aria-hidden="true"><i /><i /><i /></span></div>}
        <div ref={end} />
      </main>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
        <div className="input-wrap">
          <label htmlFor="msg" className="sr-only">Your question</label>
          <input id="msg" value={text} maxLength={200} placeholder="Type your question" autoComplete="off" onChange={(e) => setText(e.target.value)} />
        </div>
        <Button type="submit" disabled={!text.trim() || typing}><Icon name="send" />Send</Button>
      </form>
      <BottomNav />
    </>
  );
}
