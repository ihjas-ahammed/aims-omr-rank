/*
 * Mobile score entry screen (batch -> exam -> student -> tick marks -> save & next).
 * A batch has one or more class files (B3: B3_CS, B3_NONCS, B3_NONMATH). They are entered together, and every
 * student gets the paper of their own file, with its maximum and answer key.
 *
 * SHARED FILE: kept byte-identical in
 *   aims-desktop-apps/AUTO TEXT/main/static/js/score-entry/ScoreEntryCore.jsx
 *   aims-omr-rank/src/components/scorecards/score-entry/ScoreEntryCore.jsx
 * It uses the global React and only talks to storage through the `api` prop:
 *   getFiles()                          -> ['B2.csv', ...]
 *   getClassData(file)                  -> { headers, rows, improvement_metadata? }
 *   getAnswerKey(header, baseClass)     -> answer key object or null
 *   getQuestionMarks(file, header)      -> { NAME: { set, marks } }, for exams with question-wise valuation
 *   writeCell(file, row, col, value, { name, header }, { set, marks }?) -> { success } or { error }
 *   getAbsent(file, header)             -> names without a punch on the exam day, or null when not known
 *   downloadReports(files, onStep)      -> text for the user; downloads the latest exam reports of these files as a ZIP
 *   subscribe(callback)                 -> unsubscribe function; callback(what, files): data may have changed
 *                                          ('attendance': only the punches), in these files or in any when not given
 *   watchAutoSend(show)                 -> unsubscribe function; show(status) gets the queue of scorecards
 *   sending                             -> only where the server sends: { setup, choose, unsent, sendUnsent, stop, screen, button, newButton }
 *   wifiLink()                          -> only on a server: the link for devices on the same Wi-Fi
 */
(function () {
    const { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } = React;

    const LS = { setup: 'aims_se_setup', mode: 'aims_se_search_mode', marks: 'aims_se_marks', queue: 'aims_se_queue', runOn: 'aims_se_run_on', blind: 'aims_se_blind', showAbsent: 'aims_se_show_absent', swipes: 'aims_se_swipes' };
    const readLs = (key, fallback) => {
        try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (e) { return fallback; }
    };
    const writeLs = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ } };

    // ---------- helpers ----------
    const fmt = (n) => String(Math.round(n * 100) / 100);
    const groupOf = (file) => String(file || '').replace(/\.csv$/i, '').split('_').slice(1).join(' ');     // CS, NONMATH, ...
    const baseClass = (file) => String(file || '').replace(/\.csv$/i, '').split('_')[0];
    const cleanScore = (v) => {
        const s = String(v === null || v === undefined ? '' : v).trim();
        return s === '-1' || s.toUpperCase() === 'A' ? 'A' : s;
    };
    const sameScore = (a, b) => a === b || (a !== '' && b !== '' && a !== 'A' && b !== 'A' && Number(a) === Number(b));
    // MHD ADHIL K P can be found from M (MHDADHILKP) and from A (ADHILKP). Initials after the name do not count.
    const startsOf = (name) => {
        const words = String(name || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
        return words.map((w, i) => (i === 0 || w.length > 2 ? words.slice(i).join('') : '')).filter(Boolean);
    };

    function parseExam(header) {
        const raw = String(header || '').trim();
        const m = raw.replace(/^[*#^]\s*/, '').match(/^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\s+(.+?)\s+(\d+(?:\.\d+)?)$/);
        if (!m) return null;
        const day = Number(m[1]);
        const month = Number(m[2]);
        const improvement = /^[#^]/.test(raw);
        return {
            header, day, month, subject: m[3], max: Number(m[4]),
            kind: improvement ? 'Improvement' : (raw.startsWith('*') || Number(m[4]) > 25 ? 'Cumulative' : 'Daily'),
            improvement,
            // Headers carry no year. The school year starts in April, so January sorts after December.
            order: ((month + 8) % 12) * 31 + day,
        };
    }
    const MONTHS = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const examLabel = (e) => `${e.day} ${MONTHS[e.month] || e.month} · ${e.subject}`;

    // The exams of a batch: the papers of one day and kind belong together, one paper for each file.
    // `lists`: [{ file, headers, rows }], the longest list first. It decides which exams there are.
    function examGroups(lists) {
        const days = new Map();
        lists.forEach(({ file, headers, rows }) => {
            const people = rows.filter((r) => String(r[1] || '').trim());
            headers.slice(3).forEach((h, position) => {
                const e = parseExam(h);
                if (!e || !people.length) return;
                const kind = (String(h).trim().match(/^[*#^]/) || [''])[0];
                const day = `${kind}${e.day}/${e.month}`;
                if (!days.has(day)) days.set(day, []);
                days.get(day).push({ ...e, file, position, key: `${file}|${h}`, total: people.length, entered: people.filter((r) => cleanScore(r[position + 3]) !== '').length });
            });
        });
        const common = (a, b) => [...new Set(a.subject.toUpperCase())].filter((ch) => /[A-Z]/.test(ch) && b.subject.toUpperCase().includes(ch)).length;
        const groups = [];
        days.forEach((papers) => {
            const today = [];
            lists.forEach(({ file }) => {
                const own = papers.filter((p) => p.file === file);
                const other = own.filter((p) => {
                    const same = today.find((g) => g.header === p.header);
                    if (same) same.papers.push(p);
                    return !same;
                });
                // Another header is the same exam without some subjects: join it to the most similar one.
                other.forEach((p) => {
                    const free = today.filter((g) => !g.papers.some((x) => x.file === file)).sort((a, b) => common(b.papers[0], p) - common(a.papers[0], p));
                    if (free.length) free[0].papers.push(p);
                    else today.push({ header: p.header, papers: [p] });
                });
            });
            groups.push(...today);
        });
        const sum = (g, what) => g.papers.reduce((n, p) => n + p[what], 0);
        return groups.map((g) => ({ ...g, main: g.papers[0], total: sum(g, 'total'), entered: sum(g, 'entered') }))
            .sort((a, b) => b.main.order - a.main.order || b.main.position - a.main.position);
    }

    function questionMax(q) {
        const m = q && (q.marks ?? q.max_marks ?? q.score);
        return m !== undefined && m !== null && String(m).trim() !== '' && Number(m) > 0 ? Number(m) : 1;
    }

    function parseSets(answerKey) {
        if (!answerKey || typeof answerKey !== 'object') return [];
        if (answerKey.sets && typeof answerKey.sets === 'object') {
            const sets = Object.entries(answerKey.sets)
                .filter(([, v]) => v && Array.isArray(v.questions) && v.questions.length > 0)
                .map(([label, v], i) => {
                    const m = label.match(/\b([A-Z])\b$/i) || label.match(/set\s*([A-Z0-9]+)/i);
                    return { key: (m ? m[1] : String.fromCharCode(65 + i)).toUpperCase(), label, questions: v.questions };
                });
            if (sets.length > 0) return sets;
        }
        return Array.isArray(answerKey.questions) && answerKey.questions.length > 0
            ? [{ key: 'A', label: 'Set A', questions: answerKey.questions }] : [];
    }

    // A new subject or section letter starts a section. Each section has its own question numbers.
    function splitSections(questions) {
        const sections = [];
        questions.forEach((q, index) => {
            const letter = String(q.section || '').replace(/^section\s*/i, '').trim();
            const subject = String(q.subject || '').trim();
            let last = sections[sections.length - 1];
            if (!last || last.letter !== letter || last.subject !== subject) {
                last = { letter, subject, items: [] };
                sections.push(last);
            }
            last.items.push({ q, index, label: String(q.q_no || last.items.length + 1) });
        });
        return sections;
    }

    // ---------- answer text and figures ----------
    // In an answer key, **term** is a highlighted term. A figure is an <svg> in `svg` (text or list) or inside a text.
    const SVG = /<svg[\s\S]*?<\/svg>/gi;
    function figuresOf(q) {
        const texts = [q.svg, q.question, q.options, q.answer, q.valuation_scheme].flat().map((x) => (x && typeof x === 'object' ? x.step || x.point : x));
        return [...new Set(texts.flatMap((x) => String(x || '').match(SVG) || []))];
    }
    // As a picture, so nothing inside a figure can run. Written again by the browser, because a picture must be correct XML.
    const svgUrl = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(new XMLSerializer().serializeToString(new DOMParser().parseFromString(svg, 'text/html').querySelector('svg')))}`;
    const Figures = ({ q }) => figuresOf(q).map((svg, i) => <img key={i} className="se-figure" src={svgUrl(svg)} alt="Figure" />);
    function writeText(el, text) {
        el.textContent = '';
        text.split(/\*\*([\s\S]+?)\*\*/).forEach((part, i) => {
            if (i % 2 === 0) { el.append(part); return; }
            const mark = document.createElement('mark');
            mark.textContent = part;
            el.append(mark);
        });
    }

    // ---------- math text ----------
    // React never owns the children of this span, so MathJax can rewrite them safely.
    let mathBatch = new Map(); // element -> its source text
    let mathChain = Promise.resolve();
    function queueMath(el, source) {
        mathBatch.set(el, source);
        if (mathBatch.size > 1) return;
        const flush = (triesLeft) => {
            if (!window.MathJax || !window.MathJax.typesetPromise) {
                if (triesLeft > 0) setTimeout(() => flush(triesLeft - 1), 250);
                else mathBatch = new Map();
                return;
            }
            const batch = [...mathBatch];
            mathBatch = new Map();
            mathChain = mathChain.then(() => {
                const live = batch.filter(([e]) => e.isConnected);
                // Start from the source text, or anything already typeset would appear twice.
                live.forEach(([e, text]) => writeText(e, text));
                return live.length ? window.MathJax.typesetPromise(live.map(([e]) => e)) : null;
            }).catch(() => {});
        };
        setTimeout(() => flush(60), 0);
    }
    function MathText({ text, className }) {
        const ref = useRef(null);
        const value = (Array.isArray(text) ? text.join(', ') : String(text ?? '')).replace(SVG, '').trim();
        useEffect(() => {
            const el = ref.current;
            if (window.MathJax && window.MathJax.typesetClear) window.MathJax.typesetClear([el]);
            writeText(el, value);
            if (/\$|\\\(|\\\[/.test(value)) queueMath(el, value);
        }, [value]);
        return <span ref={ref} className={className} />;
    }

    const Icon = ({ d, size = 20 }) => (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
    );
    const TICK = 'M5 12.5l4.5 4.5L19 7';
    const TICK_ALL = 'M2 12.5l4.5 4.5L16 7M12 16.5l.5.5L22 7';
    const SEARCH = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16.2 16.2L20.5 20.5';
    const CLOSE = 'M6 6l12 12M18 6L6 18';
    const SEND = 'M21 3L10 14M21 3l-7 18-4-7-7-4z';
    const DOWN = 'M6 9l6 6 6-6';
    const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
    const WIFI = 'M3 9.5a13 13 0 0 1 18 0M6 12.8a8.6 8.6 0 0 1 12 0M9 16a4.3 4.3 0 0 1 6 0M12 19.4v.1';
    const BACK = 'M15 5l-7 7 7 7';
    const DOWNLOAD = 'M12 4v11M7 10.5l5 5 5-5M5 20h14';

    // ---------- double tap ----------
    // A single tap waits a moment, because opening something at once would move it away from the second tap.
    function useTaps() {
        const waiting = useRef(null);
        useEffect(() => () => clearTimeout(waiting.current && waiting.current.timer), []);
        return (e, key, single, double) => {
            const first = waiting.current;
            waiting.current = null;
            if (first) clearTimeout(first.timer);
            if (first && first.key === key) { double(); return; }
            if (first) first.single();
            if (e.detail === 0) { single(); return; } // Enter or Space
            const timer = setTimeout(() => { waiting.current = null; single(); }, 250);
            waiting.current = { key, single, timer };
        };
    }

    // ---------- swipe a student in the list ----------
    const SWIPE = 70;       // how far before letting go counts
    // labels: what each side does now, shown behind the row. Up and down stays scrolling (touch-action in the CSS).
    function SwipeRow({ labels, onSwipe, children }) {
        const [dx, setDx] = useState(0);
        const drag = useRef(null);                  // { id, x, y, across }
        const swiped = useRef(0);                   // when: the click that follows a swipe must not open the student
        const down = (e) => { if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, across: false }; };
        const move = (e) => {
            const d = drag.current;
            if (!d || d.id !== e.pointerId) return;
            const x = e.clientX - d.x;
            const y = e.clientY - d.y;
            if (!d.across) {
                if (Math.abs(y) > 10 && Math.abs(y) >= Math.abs(x)) { drag.current = null; return; }
                if (Math.abs(x) < 12 || Math.abs(x) < Math.abs(y) * 1.5) return;
                d.across = true;
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* the finger is gone */ }
            }
            setDx(Math.max(-120, Math.min(120, x)));
        };
        const end = (e) => {
            const d = drag.current;
            drag.current = null;
            setDx(0);
            if (!d || !d.across) return;
            swiped.current = e.timeStamp;
            const x = e.clientX - d.x;
            if (e.type === 'pointerup' && Math.abs(x) >= SWIPE) onSwipe(x < 0 ? 'left' : 'right');
        };
        return (
            <li
                className={`se-swipe${dx ? (dx < 0 ? ' is-left' : ' is-right') : ''}${Math.abs(dx) >= SWIPE ? ' is-armed' : ''}`}
                onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
                onClickCapture={(e) => { if (e.timeStamp - swiped.current < 400) e.stopPropagation(); }}
            >
                {dx !== 0 && <span className="se-swipe-label" aria-hidden="true">{labels[dx < 0 ? 'left' : 'right']}</span>}
                <div style={dx ? { transform: `translateX(${dx}px)` } : undefined}>{children}</div>
            </li>
        );
    }

    // ---------- one question ----------
    // The whole question, answer and valuation scheme of the answer key.
    function QuestionDetails({ q }) {
        const scheme = q.valuation_scheme;
        return (
            <div className="se-q-more">
                {q.question && <p><MathText text={q.question} /></p>}
                {q.answer && <p className="se-full-answer"><MathText text={q.answer} /></p>}
                <Figures q={q} />
                {Array.isArray(q.options) && q.options.length > 0 && (
                    <ul>{q.options.map((o, i) => <li key={i}><MathText text={o} /></li>)}</ul>
                )}
                {Array.isArray(scheme) && scheme.length > 0 && (
                    <ul className="se-scheme">
                        {scheme.map((s, i) => (
                            <li key={i}><MathText text={typeof s === 'string' ? s : (s.step || s.point || 'Step')} />{s.marks !== undefined && <b>{s.marks}</b>}</li>
                        ))}
                    </ul>
                )}
                {typeof scheme === 'string' && scheme.trim() && <p><MathText text={scheme} /></p>}
            </div>
        );
    }

    function QuestionRow({ q, label, where, value, onChange }) {
        const [open, setOpen] = useState(false);
        const max = questionMax(q);
        const state = value >= max ? 'full' : value > 0 ? 'part' : 'none';
        const tick = () => onChange(state === 'full' ? 0 : max);
        const onTap = useTaps();
        const tapRow = (e) => {
            if (e.target.closest('.se-q-slide, .se-tick')) return;
            const onText = e.target.closest('.se-q-text');
            onTap(e, 'row', () => { if (onText) setOpen((was) => !was); }, tick);
        };
        return (
            <li className={`se-q is-${state}`} onClick={tapRow}>
                <div className="se-q-main">
                    <button type="button" className="se-q-text" aria-expanded={open}>
                        <span className="se-q-no">{label}</span>
                        <MathText className="se-q-answer" text={q.answer || q.question || 'No answer in key'} />
                        {figuresOf(q).length > 0 && <span className="se-has-figure">Figure</span>}
                    </button>
                    <div className="se-q-slide">
                        <span className="se-q-mark"><b>{fmt(value)}</b>/{fmt(max)}</span>
                        <input
                            type="range" min="0" max={max} step="1" value={value}
                            style={{ '--fill': `${(value / max) * 100}%` }}
                            aria-label={`Marks for ${where}question ${label}`}
                            onChange={(e) => onChange(Number(e.target.value))}
                        />
                    </div>
                    <button
                        type="button" className="se-tick" aria-pressed={state === 'full'}
                        aria-label={`Full marks for ${where}question ${label}`}
                        onClick={tick}
                    >
                        <Icon d={TICK} size={20} />
                    </button>
                </div>
                {open && (
                    <QuestionDetails q={q} />
                )}
            </li>
        );
    }

    // ---------- blind mode: only the question numbers ----------
    // Tap: full marks, or none again. Double tap: the answer, and the marks stay as they were. Hold (or right click): the slider opens, and sliding on without
    // letting go already sets the marks.
    function QuestionBlock({ label, name, max, value, active, onChange, onHold, onDouble }) {
        const tapped = useRef(0);                   // when: the first tap counts at once, a second one takes it back
        const press = useRef(null);                 // { x, from, timer, held }
        const root = useRef(null);
        useEffect(() => {
            // While the held finger sets marks, the row of blocks must not scroll sideways. React's own touch events cannot stop it.
            const stay = (e) => { if (press.current && press.current.held && e.cancelable) e.preventDefault(); };
            const el = root.current;
            el.addEventListener('touchmove', stay, { passive: false });
            return () => { el.removeEventListener('touchmove', stay); clearTimeout(press.current && press.current.timer); };
        }, []);
        const state = value >= max ? 'full' : value > 0 ? 'part' : 'none';
        const hold = (el, id) => {
            const p = press.current;
            if (p) {
                if (p.held) return;
                clearTimeout(p.timer);
                p.held = true;
                if (id !== undefined && el.isConnected) { try { el.setPointerCapture(id); } catch (err) { /* the finger is gone */ } }
            }
            if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(15);
            onHold();
        };
        const down = (e) => {
            if (e.button !== 0) { press.current = null; return; }
            const el = e.currentTarget;
            const id = e.pointerId;
            press.current = { x: e.clientX, y: e.clientY, from: value, held: false, down: true, timer: setTimeout(() => hold(el, id), 380) };
        };
        const move = (e) => {
            const p = press.current;
            if (!p || !p.down) return;
            const dx = e.clientX - p.x;
            if (!p.held) {
                if (Math.hypot(dx, e.clientY - p.y) > 10) clearTimeout(p.timer);
                return;
            }
            const next = Math.min(max, Math.max(0, Math.round(p.from + dx / 32)));
            if (next !== value) onChange(next);
        };
        const up = () => { if (press.current) { clearTimeout(press.current.timer); press.current.down = false; } };
        const click = (e) => {
            const held = press.current && press.current.held;
            press.current = null;
            if (held) return;
            const second = e.detail !== 0 && e.timeStamp - tapped.current < 300;
            tapped.current = second || e.detail === 0 ? 0 : e.timeStamp;
            if (second) onDouble();
            else onChange(state === 'full' ? 0 : max, true);
        };
        return (
            <button
                ref={root} type="button" className={`se-block is-${state}${active ? ' is-active' : ''}`} style={{ '--fill': `${(value / max) * 100}%` }}
                aria-label={`${name}, ${fmt(value)} of ${fmt(max)}`} aria-pressed={state === 'full'}
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}
                onContextMenu={(e) => { e.preventDefault(); hold(e.currentTarget); }}
            >
                {label}<small>{state === 'part' ? `${fmt(value)}/${fmt(max)}` : `${fmt(max)} ${max === 1 ? 'mark' : 'marks'}`}</small>
            </button>
        );
    }

    // ---------- type the total directly ----------
    function TotalPad({ max, value, onChange }) {
        const num = value === '' ? 0 : Number(value) || 0;
        const limit = max > 0 ? max : 100;
        const step = (d) => onChange(fmt(Math.min(limit, Math.max(0, num + d))));
        return (
            <div className="se-total-pad">
                <div className="se-stepper">
                    <button type="button" onClick={() => step(-0.5)} aria-label="Half a mark less">−</button>
                    <input
                        inputMode="decimal" value={value} placeholder="0" aria-label="Total score"
                        onChange={(e) => onChange(e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))}
                    />
                    <button type="button" onClick={() => step(0.5)} aria-label="Half a mark more">+</button>
                </div>
                <input
                    type="range" min="0" max={limit} step="1" value={Math.min(limit, num)} aria-label="Total score slider"
                    style={{ '--fill': `${Math.min(100, (num / limit) * 100)}%` }}
                    onChange={(e) => onChange(e.target.value)}
                />
            </div>
        );
    }

    // ---------- student card ----------
    // Asked right after the mark is saved: without a number the scorecard cannot be sent.
    function NumberSheet({ student, onSave, onClose }) {
        const [text, setText] = useState('');
        const [error, setError] = useState('');
        const [busy, setBusy] = useState(false);
        const submit = async (e) => {
            e.preventDefault();
            const parts = text.split(',').map((p) => p.replace(/\D/g, '')).filter(Boolean);
            if (!parts.length || parts.some((p) => p.length < 10 || p.length > 15)) { setError('Enter a number with 10 digits.'); return; }
            setBusy(true);
            setError('');
            try { await onSave(parts.join(', ')); } catch (err) { setError(err.message || String(err)); setBusy(false); }
        };
        return (
            <div className="se-sheet-back" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
                <form className="se-sheet" role="dialog" aria-modal="true" aria-label={`Parent's number of ${student.name}`} onSubmit={submit} noValidate>
                    <h2>{student.name}</h2>
                    <p>Score saved. There is no parent's number yet, so the scorecard cannot be sent.</p>
                    <label>Parent's WhatsApp number
                        <input type="tel" inputMode="tel" autoComplete="off" autoFocus placeholder="10 digits" value={text} onChange={(e) => setText(e.target.value)} />
                    </label>
                    {error && <div role="alert">{error}</div>}
                    <div className="se-sheet-row">
                        <button type="button" onClick={onClose}>Skip</button>
                        <button type="submit" className="is-main" disabled={busy}>{busy ? 'Saving…' : 'Save number'}</button>
                    </div>
                </form>
            </div>
        );
    }

    function AnswerSheet({ title, q, onClose }) {
        return (
            <div className="se-sheet-back is-answer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
                <div className="se-sheet" role="alertdialog" aria-modal="true" aria-label={`Answer of ${title}`}>
                    <h2>{title}<small>{fmt(questionMax(q))} {questionMax(q) === 1 ? 'mark' : 'marks'}</small></h2>
                    <div className="se-sheet-text">
                        <QuestionDetails q={q} />
                        {!q.answer && <p>There is no answer in the key.</p>}
                    </div>
                    <button type="button" className="is-main" autoFocus onClick={onClose}>Close</button>
                </div>
            </div>
        );
    }

    function StudentCard({ student, swipeSide, exam, sets, keyState, questionWise, record, defaultSet, onRecord, onSave, onFullMarks, onSkip, onClose, onTouch }) {
        // A stored breakdown is only trusted if it was never saved, or still matches the saved score.
        const usable = record && (record.saved === null || sameScore(record.saved, student.score));
        const [setIdx, setSetIdx] = useState(Math.min(usable ? record.set : defaultSet, Math.max(0, sets.length - 1)));
        const [marks, setMarks] = useState(usable ? record.marks : {});
        const [manual, setManual] = useState(usable && record.manual !== null ? record.manual : null);
        const [dirty, setDirty] = useState(Boolean(usable && record.saved === null));
        const [confirmZero, setConfirmZero] = useState(false);
        const [blind, setBlind] = useState(() => readLs(LS.blind, false));
        const [sliding, setSliding] = useState(null);       // blind mode: the question with the slider
        const [answer, setAnswer] = useState(null);         // blind mode: { item, title } of the answer on top
        const recordRef = useRef(record);
        const beforeTap = useRef(null);
        const [closed, setClosed] = useState([]);           // the subjects closed by hand; all start open

        // The slider opens at the bottom: move the held block up when it would be covered.
        const sliderRef = useRef(null);
        useLayoutEffect(() => {
            const bar = sliderRef.current;
            const box = bar && bar.closest('.se-scroll');
            const block = box && box.querySelector('.se-block.is-active');
            const hidden = block ? block.getBoundingClientRect().bottom + 10 - bar.getBoundingClientRect().top : 0;
            if (hidden > 0) box.scrollTop += hidden;
        }, [sliding]);

        const questions = sets.length ? sets[setIdx].questions : [];
        const setKey = `${setIdx}:${questions.length}`;
        const current = marks[setKey] || {};
        const byTotal = questions.length === 0 || manual !== null;
        const total = byTotal ? Number(manual || 0) : questions.reduce((sum, q, i) => sum + (current[i] || 0), 0);
        const hasEntry = !byTotal || (manual !== null && manual !== '' && !Number.isNaN(Number(manual)));
        const tooHigh = student.max > 0 && total > student.max;

        const commit = (next) => {
            const rec = { set: setIdx, marks, manual, saved: null, ...next };
            if (next.set !== undefined) { setSetIdx(next.set); setClosed([]); setSliding(null); }
            if (next.marks !== undefined) setMarks(next.marks);
            if (next.manual !== undefined) setManual(next.manual);
            setDirty(true);
            setConfirmZero(false);
            recordRef.current = rec;
            onRecord(rec);
            onTouch();
        };
        // Everything as before the first tap, so looking at an answer never leaves a change to save.
        const openAnswer = (item, title) => {
            const was = beforeTap.current;
            if (was) { setMarks(was.marks); setDirty(was.dirty); recordRef.current = was.record; onRecord(was.record); }
            setAnswer({ item, title });
        };
        const setMark = (i, v) => commit({ marks: { ...marks, [setKey]: { ...current, [i]: v } } });
        // Full marks for a whole subject. A second tap brings back the marks from before.
        const beforeRef = useRef({});
        const isFull = (items) => items.every((it) => (current[it.index] || 0) >= questionMax(it.q));
        const toggleSection = (items) => {
            const id = `${setKey}:${items[0].index}`;
            const full = isFull(items);
            const old = full ? beforeRef.current[id] || {} : Object.fromEntries(items.map((it) => [it.index, current[it.index] || 0]));
            beforeRef.current[id] = full ? null : old;
            const next = Object.fromEntries(items.map((it) => [it.index, full ? old[it.index] || 0 : questionMax(it.q)]));
            commit({ marks: { ...marks, [setKey]: { ...current, ...next } } });
        };
        const tickAll = () => commit({ marks: { ...marks, [setKey]: Object.fromEntries(questions.map((q, i) => [i, questionMax(q)])) } });

        const alreadyEntered = student.score !== '' && !dirty;
        const save = () => {
            if (alreadyEntered) { onSkip(); return; }
            if (!hasEntry || tooHigh) return;
            if (total === 0 && !confirmZero) { setConfirmZero(true); return; }
            onSave(fmt(total), { set: setIdx, marks, manual });
        };

        const sections = splitSections(questions);
        // Numbers start again in every subject, or run on through the whole paper.
        const [runOn, setRunOn] = useState(() => readLs(LS.runOn, false));
        const switchNumbers = () => { writeLs(LS.runOn, !runOn); setRunOn(!runOn); };
        const onTap = useTaps();
        const switchBlind = () => { writeLs(LS.blind, !blind); setBlind(!blind); setSliding(null); };
        const labelOf = (it) => (runOn && sections.length > 1 ? String(it.index + 1) : it.label);
        const whereOf = (sec) => (sections.length > 1 && sec.subject ? `${sec.subject} ` : '');
        const slidingSec = blind && !byTotal && sliding !== null ? sections.find((sec) => sec.items.some((it) => it.index === sliding)) : null;
        const slidingItem = slidingSec ? slidingSec.items.find((it) => it.index === sliding) : null;
        return (
            <section className="se-card" aria-label={student.name}>
                <header className="se-card-head">
                    <div onClick={(e) => onTap(e, 'student', () => {}, () => { if (student.score === '' && keyState !== 'loading') onFullMarks(setIdx); })}>
                        <h2>{student.name}</h2>
                        <p>
                            No. {student.no}
                            {student.group && <span className="se-group">{student.group}: {exam.subject}, out of {fmt(student.max)}</span>}
                            {questionWise && <span className="se-qwise">Question-wise</span>}
                            {swipeSide && <span className="se-qwise">Sets swipe {swipeSide}</span>}
                            {student.score !== '' && <span className="se-saved">{student.score === 'A' ? 'Marked absent' : `Entered: ${student.score}`}</span>}
                            {exam.improvement && student.registered === false && <span className="se-warn">Not registered for this exam</span>}
                        </p>
                    </div>
                    <button type="button" className="se-icon-btn" onClick={onClose} aria-label="Close student"><Icon d={CLOSE} /></button>
                </header>

                <div className="se-tools">
                    {!byTotal && sets.length > 1 && (
                        <div className="se-seg" role="group" aria-label="Question paper set">
                            {sets.map((s, i) => (
                                <button key={s.label} type="button" aria-pressed={i === setIdx} onClick={() => commit({ set: i })}>{s.label}</button>
                            ))}
                        </div>
                    )}
                    {!byTotal && <button type="button" className="se-chip" onClick={tickAll}>Tick all</button>}
                    {questions.length > 0 && (
                        <button type="button" className="se-chip" onClick={() => commit({ manual: manual === null ? (total ? fmt(total) : '') : null })}>
                            {manual === null ? 'Type total' : 'Use answer key'}
                        </button>
                    )}
                    {!byTotal && <button type="button" className="se-chip" aria-pressed={blind} onClick={switchBlind}>Blind</button>}
                </div>

                {keyState === 'loading' && <p className="se-note">Loading answer key…</p>}
                {keyState === 'none' && <p className="se-note">This exam has no answer key yet, so enter the total.</p>}
                {keyState === 'error' && <p className="se-note">Couldn't load the answer key. You can still enter the total.</p>}

                {questionWise && byTotal && questions.length > 0 && <p className="se-note">Only the total is saved this way, not the marks of each question.</p>}

                {byTotal ? (keyState !== 'loading' && (
                    <TotalPad max={student.max} value={manual || ''} onChange={(v) => commit({ manual: v })} />
                )) : (
                    sections.map((sec, si) => {
                        const isOpen = blind || sections.length === 1 || !closed.includes(si);
                        const tickSection = () => { setSliding(null); toggleSection(sec.items); };
                        const title = (
                            <>
                                {sec.letter && <i>{sec.letter}</i>}
                                <span>
                                    {sec.subject || `Section ${sec.letter || si + 1}`}
                                    {runOn && sections.length > 1 && <small>{sec.items[0].index + 1}{sec.items.length > 1 && `–${sec.items[sec.items.length - 1].index + 1}`}</small>}
                                </span>
                                <b>{fmt(sec.items.reduce((sum, it) => sum + (current[it.index] || 0), 0))}/{fmt(sec.items.reduce((sum, it) => sum + questionMax(it.q), 0))}</b>
                            </>
                        );
                        return (
                        <div key={`${setKey}-${si}`} className="se-section">
                            {(sections.length > 1 || (blind && sec.subject)) && (
                                <h3>
                                    {blind ? (
                                        <button type="button" className="se-sec-name" onClick={tickSection}>{title}</button>
                                    ) : (
                                        <button type="button" className="se-sec-toggle" aria-expanded={isOpen} onClick={(e) => onTap(e, si, () => setClosed(isOpen ? [...closed, si] : closed.filter((x) => x !== si)), tickSection)}>
                                            <Icon d={DOWN} size={18} />
                                            {title}
                                        </button>
                                    )}
                                    <button
                                        type="button" className="se-tick-all" aria-pressed={isFull(sec.items)}
                                        onClick={tickSection}
                                        aria-label={`Full marks for all of ${sec.subject || `section ${sec.letter || si + 1}`}`}
                                    >
                                        <Icon d={TICK_ALL} size={18} />
                                    </button>
                                </h3>
                            )}
                            {blind ? (
                                <div className={`se-blocks${sec.items.length > 6 ? ' is-many' : ''}`}>
                                    {sec.items.map((it) => (
                                        <QuestionBlock
                                            key={it.index} label={labelOf(it)} name={`${whereOf(sec)}question ${labelOf(it)}`} max={questionMax(it.q)}
                                            value={current[it.index] || 0} active={sliding === it.index}
                                            onChange={(v, isTap) => {
                                                if (isTap) beforeTap.current = { marks, dirty, record: recordRef.current };
                                                if (sliding !== it.index) setSliding(null);
                                                setMark(it.index, v);
                                            }}
                                            onHold={() => setSliding(it.index)} onDouble={() => openAnswer(it, `${sec.subject || 'Question'} ${labelOf(it)}`)}
                                        />
                                    ))}
                                </div>
                            ) : isOpen && <ol>
                                {sec.items.map((it) => (
                                    <QuestionRow
                                        key={it.index} q={it.q} label={labelOf(it)} where={whereOf(sec)}
                                        value={current[it.index] || 0} onChange={(v) => setMark(it.index, v)}
                                    />
                                ))}
                            </ol>}
                        </div>
                        );
                    })
                )}

                {answer && <AnswerSheet title={answer.title} q={answer.item.q} onClose={() => setAnswer(null)} />}
                {slidingItem && (
                    <div ref={sliderRef} className={`se-part is-${(current[sliding] || 0) >= questionMax(slidingItem.q) ? 'full' : current[sliding] ? 'part' : 'none'}`}>
                        <span>{slidingSec.subject} <b>{labelOf(slidingItem)}</b></span>
                        <input
                            type="range" min="0" max={questionMax(slidingItem.q)} step="1" value={current[sliding] || 0}
                            style={{ '--fill': `${((current[sliding] || 0) / questionMax(slidingItem.q)) * 100}%` }}
                            aria-label={`Marks for ${whereOf(slidingSec)}question ${labelOf(slidingItem)}`}
                            onChange={(e) => setMark(sliding, Number(e.target.value))}
                        />
                        <output>{fmt(current[sliding] || 0)}/{fmt(questionMax(slidingItem.q))}</output>
                        <button type="button" className="se-icon-btn" onClick={() => setSliding(null)} aria-label="Close slider"><Icon d={CLOSE} size={18} /></button>
                    </div>
                )}

                <footer className="se-savebar">
                    <div className={`se-total${tooHigh ? ' is-over' : ''}`}>
                        <b>{alreadyEntered ? student.score : fmt(total)}</b>
                        <span>{tooHigh ? `over ${fmt(student.max)}` : `/ ${fmt(student.max)}`}</span>
                    </div>
                    {!byTotal && sections.length > 1 && (
                        <button type="button" className="se-chip" aria-pressed={runOn} aria-label={`Number the questions 1 to ${questions.length} through all subjects`} onClick={switchNumbers}>
                            1–{questions.length}
                        </button>
                    )}
                    <button
                        type="button" className={`se-save${confirmZero ? ' is-confirm' : ''}`} onClick={save}
                        disabled={!alreadyEntered && (!hasEntry || tooHigh || keyState === 'loading')}
                    >
                        {alreadyEntered ? 'Next student' : confirmZero ? 'Tap again to save 0' : 'Save & next'}
                    </button>
                </footer>
            </section>
        );
    }

    // ---------- letter by letter search ----------
    // Adds every letter the remaining names share, so one tap can jump from F to FATHIMA.
    function extendPrefix(starts, prefix) {
        const left = starts.filter((n) => n.startsWith(prefix));
        if (left.length < 2) return prefix;
        let p = prefix;
        while (left.every((n) => n.length > p.length && n[p.length] === left[0][p.length])) p += left[0][p.length];
        return p;
    }

    // Students are { name, no, starts: startsOf(name) }. First names first, then names where a later part matches.
    const byLetters = (students, prefix) => {
        const first = (s) => (s.starts[0] || '').startsWith(prefix);
        const found = students.filter((s) => s.starts.some((n) => n.startsWith(prefix)));
        return [...found.filter(first), ...found.filter((s) => !first(s))];
    };
    // A number finds the student number. Text finds names that start with it first, then later words.
    const byText = (students, text) => {
        const q = text.trim().toUpperCase();
        if (/^\d+$/.test(q)) return students.filter((s) => s.no.startsWith(q));
        const words = q.split(/\s+/);
        const rank = (s) => {
            const n = s.name.toUpperCase();
            if (n.startsWith(q)) return 0;
            const parts = n.split(/[^A-Z0-9]+/);
            if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 1;
            return n.includes(q) ? 2 : 9;
        };
        return students.map((s) => [rank(s), s]).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
    };

    // One letter on each key, or the next two when they still fit: at most two rows of letters give at most four rows of pairs.
    function nextKeys(starts, prefix) {
        const rest = starts.filter((n) => n.startsWith(prefix) && n.length > prefix.length).map((n) => n.slice(prefix.length));
        const keys = (size) => [...new Set(rest.map((n) => n.slice(0, size)))].sort();
        const pairs = keys(2);
        return keys(1).length <= 12 && pairs.length <= 24 ? pairs : keys(1);
    }

    function LetterPicker({ students, path, onPath }) {
        const prefix = path.length ? path[path.length - 1] : '';
        const starts = students.flatMap((s) => s.starts);
        const count = (key) => students.filter((s) => s.starts.some((n) => n.startsWith(prefix + key))).length;
        return (
            <div className="se-letters">
                {prefix && (
                    <div className="se-prefix">
                        <span>{prefix}<i /></span>
                        <button type="button" onClick={() => onPath(path.slice(0, -1))}>Undo letter</button>
                        <button type="button" onClick={() => onPath([])}>Clear</button>
                    </div>
                )}
                <div className="se-keys">
                    {nextKeys(starts, prefix).map((key) => (
                        <button key={key} type="button" onClick={() => onPath([...path, extendPrefix(starts, prefix + key)])} aria-label={`${key}, ${count(key)} students`}>
                            {key}<small>{count(key)}</small>
                        </button>
                    ))}
                </div>
            </div>
        );
    }

    window.AimsNameSearch = { startsOf, byLetters, byText, LetterPicker };      // also used by Note Checking in aims-omr-rank

    // ---------- exam report ----------
    // The latest exam reports of these files as PDF files in one ZIP
    function ReportButton({ api, files, label }) {
        const [state, setState] = useState({});         // { step }, { done } or { error }
        const download = () => {
            setState({ step: 'Reading the marks…' });
            api.downloadReports(files, (step) => setState({ step })).then((done) => setState({ done }), (err) => setState({ error: err.message }));
        };
        return (
            <div className="se-report">
                <button type="button" disabled={Boolean(state.step) || !files.length} onClick={download}><Icon d={DOWNLOAD} size={18} /><span>{state.step || label}</span></button>
                <p role="status" className={state.error ? 'is-error' : ''}>{state.error ? `Not downloaded. ${state.error}` : state.done}</p>
            </div>
        );
    }

    // The link for devices without Tailscale. Browsers copy without asking only on a tap, so the link is read before.
    function WifiLink({ api }) {
        const [link, setLink] = useState('');
        const [copied, setCopied] = useState(false);
        useEffect(() => { api.wifiLink().then(setLink).catch(() => {}); }, [api]);
        if (!link) return null;
        const copy = () => {
            const box = document.createElement('textarea');
            box.value = link;
            box.style.position = 'fixed';
            box.style.opacity = '0';
            document.body.appendChild(box);
            box.select();
            const done = document.execCommand('copy');
            box.remove();
            if (!done) { window.prompt('Wi-Fi link', link); return; }
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        };
        return <button type="button" className="se-icon-btn se-wifi" title="Copy Wi-Fi link" aria-label={copied ? 'Copied' : 'Copy Wi-Fi link'} onClick={copy}><Icon d={copied ? CHECK : WIFI} /></button>;
    }

    // ---------- sending ----------
    const isOpen = (i) => i.status === 'waiting' || i.status === 'sending';
    const SERVER_PHONE = 'this-phone';

    // The screen of the ADB phone with a card that is ready: tap where the send button is.
    function SendButtonPicker({ sending, task }) {
        const [image, setImage] = useState('');
        const [spot, setSpot] = useState(null);
        const [busy, setBusy] = useState(false);
        useEffect(() => { sending.screen(task).then(setImage).catch(() => {}); }, [sending, task]);
        const tap = (e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const [left, top] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
            setSpot({ left, top, x: Math.round(left * e.currentTarget.naturalWidth), y: Math.round(top * e.currentTarget.naturalHeight) });
        };
        return (
            <div className="se-sheet-back is-answer">
                <div className="se-sheet se-screen" role="dialog" aria-modal="true" aria-label="Tap the send button">
                    <h2>Tap the send button</h2>
                    <div className="se-screen-box">
                        {image ? <span><img src={`data:image/png;base64,${image}`} alt="Screen of the phone" onClick={tap} />{spot && <i style={{ left: `${spot.left * 100}%`, top: `${spot.top * 100}%` }} />}</span> : <p>Loading…</p>}
                    </div>
                    <button type="button" className="is-main" disabled={!spot || busy} onClick={() => { setBusy(true); sending.button(task, { x: spot.x, y: spot.y }).catch(() => setBusy(false)); }}>Send here</button>
                </div>
            </div>
        );
    }

    function SendSheet({ sending, status, papers, onStatus, onNumber, onClose }) {
        const [setup, setSetup] = useState(null);
        const [count, setCount] = useState(null);
        const [error, setError] = useState('');
        const items = status.items || [];
        const open = items.filter(isOpen);
        const state = items.map((i) => i.status).join();
        const load = useCallback(() => { sending.setup().then((s) => { setSetup(s); setError(s.error || ''); }).catch((e) => setError(e.message)); }, [sending]);
        useEffect(load, [load]);
        useEffect(() => { sending.unsent(papers).then(setCount).catch((e) => setError(e.message)); }, [sending, papers, state]);
        const run = (work) => work.then((s) => { setError(''); if (s && s.items) onStatus(s); }).catch((e) => setError(e.message));
        const app = status.method === 'adb' ? 'adb' : 'adb_business';
        const way = status.method === 'desktop' ? 'desktop' : setup && setup.device;
        const ways = !setup ? [] : [
            ...setup.devices.map((d) => ({ id: d.serial, name: d.serial === SERVER_PHONE ? 'Server phone' : d.model })),
            ...(setup.desktop ? [{ id: 'desktop', name: 'WhatsApp Desktop' }] : []),
        ];
        if (setup && way && !ways.some((w) => w.id === way)) ways.unshift({ id: way, name: way === 'desktop' ? 'WhatsApp Desktop' : way.startsWith('app:') ? way.split(':')[1] : way, away: true });
        const choose = (change) => run(sending.choose({ on: status.on, method: status.method, ...change }).then((s) => { load(); return s; }));
        const problems = items.filter((i) => i.status === 'failed' || i.status === 'no_number').reverse();
        const now = open.find((i) => i.status === 'sending') || open[0];
        const usesAdb = way && way !== 'desktop' && way !== SERVER_PHONE;
        const waiting = count === null ? 0 : Math.max(0, count - open.filter((i) => papers.some((p) => p.file === i.file && p.header === i.header)).length);
        return (
            <div className="se-sheet-back is-answer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
                <div className="se-sheet se-send" role="dialog" aria-modal="true" aria-label="Scorecards">
                    <header><h2>Scorecards</h2><button type="button" className="se-icon-btn" autoFocus aria-label="Close" onClick={onClose}><Icon d={CLOSE} /></button></header>
                    <button type="button" className="se-switch" role="switch" aria-checked={Boolean(status.on)} onClick={() => choose({ on: !status.on })}><span>Auto send</span><i /></button>
                    <div className="se-ways" role="radiogroup" aria-label="Send with">
                        {ways.map((w) => (
                            <button key={w.id} type="button" role="radio" aria-checked={w.id === way} onClick={() => choose(w.id === 'desktop' ? { method: 'desktop' } : { method: app, device: w.id })}>
                                <span>{w.name}</span>{w.away && <small>not connected</small>}
                            </button>
                        ))}
                        {!setup && !error && <p>Loading…</p>}
                    </div>
                    {usesAdb && (
                        <div className="se-apps" role="radiogroup" aria-label="WhatsApp">
                            {[['adb', 'WhatsApp'], ['adb_business', 'Business']].map(([id, name]) => (
                                <button key={id} type="button" role="radio" aria-checked={id === app} onClick={() => choose({ method: id })}>{name}</button>
                            ))}
                            {!way.startsWith('app:') && <button type="button" className="se-spot" title="The next card asks for the send button" disabled={!setup || !setup.button} onClick={() => run(sending.newButton().then(load))}>{setup && !setup.button ? 'Send button: next card' : 'Reset send button'}</button>}
                        </div>
                    )}
                    {error && <div role="alert">{error}</div>}
                    {now && (
                        <div className="se-queue" role="status">
                            <span><b>{now.name}</b>{now.status === 'sending' ? 'Sending' : now.note || 'Waiting'}</span>
                            <span className="se-count">{open.length}</span>
                            <button type="button" onClick={() => run(sending.stop())}>Stop</button>
                        </div>
                    )}
                    {problems.length > 0 && (
                        <ul className="se-problems">
                            {problems.map((i) => (
                                <li key={`${i.file}|${i.header}|${i.name}`}>
                                    <span><b>{i.name}</b>{i.note}</span>
                                    {i.status === 'no_number' && <button type="button" onClick={() => onNumber({ file: i.file, name: i.name })}>Add number</button>}
                                </li>
                            ))}
                        </ul>
                    )}
                    <button type="button" className="is-main" disabled={!waiting} onClick={() => run(sending.sendUnsent(papers))}>{count === null ? 'Send unsent' : waiting ? `Send ${waiting} unsent` : 'No unsent cards'}</button>
                </div>
            </div>
        );
    }

    // status: { on, offline, items: [{ status, note }] }, oldest card first. A waiting card has a note while the PC cannot send.
    function SendingChip({ status, onOpen }) {
        if (!status || (!status.on && !onOpen && !status.spare)) return null;
        const items = status.items || [];
        const open = items.filter(isOpen);
        const last = items.filter((i) => i.status === 'sent' || i.status === 'failed').pop();
        const [look, text, title] = status.spare ? ['wait', 'Spare', 'The main server is away. It sends the cards when it is back']
            : status.offline ? ['off', 'PC offline', 'Auto send is on, but the PC is not answering']
            : open.length && !open.some((i) => i.status === 'sending') && open.some((i) => i.note) ? ['wait', `Waiting ${open.length}`, open.find((i) => i.note).note]
            : open.length ? ['busy', `Sending ${open.length}`, `${open.length} scorecards to send`]
            : last && last.status === 'failed' ? ['fail', 'Not sent', 'The last scorecard was not sent. See the dashboard.']
            : status.on ? ['on', 'Auto', 'Auto send is on'] : ['off', 'Send', 'Auto send is off'];
        if (onOpen && !status.spare) return <button type="button" className={`se-sending is-${look}`} title={title} aria-label={`Scorecards: ${title}`} onClick={onOpen}><Icon d={SEND} size={13} />{text}</button>;
        return <span className={`se-sending is-${look}`} role="status" title={title} aria-label={title}><Icon d={SEND} size={13} />{text}</span>;
    }

    // ---------- main screen ----------
    const NO_KEY = { state: 'loading', sets: [], questionWise: false };
    window.AimsScoreEntry = function AimsScoreEntry({ api, onExit, onFull }) {
        const [files, setFiles] = useState(null);
        const [setup, setSetup] = useState(() => {
            const s = readLs(LS.setup, {});
            return { batch: s.batch || baseClass(s.file), header: s.header || '', files: s.files || [] };      // `file`: saved before the batches
        });
        const [choosing, setChoosing] = useState(() => (!setup.batch ? 'class' : !setup.header ? 'exam' : ''));
        const [data, setData] = useState({});                       // file -> { headers, rows }
        const [loadErrors, setLoadErrors] = useState({});           // file, or 'files' for the list of files -> text
        // For each paper ('file|header'):
        const [answerKeys, setAnswerKeys] = useState({});           // { state, sets, questionWise }
        const [questionMarks, setQuestionMarks] = useState({});     // the marks of every question by name
        const [absent, setAbsent] = useState({});                   // names without a punch that day, or null
        const [mode, setMode] = useState(() => readLs(LS.mode, 'type'));
        const [filter, setFilter] = useState('pending');
        const [query, setQuery] = useState('');
        const [showAbsent, setShowAbsent] = useState(() => readLs(LS.showAbsent, false));
        const [path, setPath] = useState([]);
        const [selected, setSelected] = useState('');
        const [lastSet, setLastSet] = useState(0);
        const [toast, setToast] = useState(null);
        const [autoSend, setAutoSend] = useState(null);
        const [sendOpen, setSendOpen] = useState(false);
        const [asking, setAsking] = useState(null);         // the student whose parent's number is missing
        const skippedRef = useRef(new Set());
        const onTap = useTaps();
        const doubledRef = useRef(0);                       // when: a third quick tap must not reach the student who moved up
        const [queue, setQueue] = useState([]);
        // The scores that a swipe gives: 'batch|exam' -> { at, left, right }, each side { 'header|max': preset }. Kept on this device.
        const [swipes, setSwipes] = useState(() => readLs(LS.swipes, {}));
        const [arming, setArming] = useState(null);         // { id, side }: the score of this student becomes the preset

        const searchRef = useRef(null);
        const scrollRef = useRef(null);
        const marksRef = useRef(readLs(LS.marks, {}));
        const queueRef = useRef([]);
        const chainRef = useRef(Promise.resolve());
        const changeRef = useRef({});           // file -> number of saves

        const { batch, header } = setup;
        const batches = useMemo(() => [...new Set((files || []).map(baseClass))].sort(), [files]);
        // Known from last time, so the class loads before the list of files is there.
        const fileList = (files ? files.filter((f) => baseClass(f) === batch) : setup.files).join('|');
        const batchFiles = useMemo(() => (fileList ? fileList.split('|') : []), [fileList]);
        const filesRef = useRef(batchFiles);
        filesRef.current = batchFiles;
        const setError = useCallback((what, text) => setLoadErrors((all) => ((all[what] || '') === text ? all : { ...all, [what]: text })), []);

        // --- loading ---
        const loadFiles = useCallback(() => {
            setError('files', '');
            api.getFiles().then(setFiles).catch((e) => setError('files', e.message || String(e)));
        }, [api, setError]);
        useEffect(loadFiles, [loadFiles]);

        const loadClass = useCallback(async (target) => {
            try {
                for (;;) {
                    const stamp = changeRef.current[target];
                    const d = await api.getClassData(target);
                    if (!d || d.error) throw new Error((d && d.error) || 'No data returned');
                    if (!filesRef.current.includes(target)) return;
                    if (stamp !== changeRef.current[target]) continue;       // a save has overtaken this reply
                    setData((all) => ({ ...all, [target]: d }));
                    setError(target, '');
                    return;
                }
            } catch (e) {
                setError(target, e.message || String(e));
            }
        }, [api, setError]);
        const loadBatch = useCallback((changed) => { filesRef.current.filter((f) => !changed || changed.includes(f)).forEach(loadClass); }, [loadClass]);
        useEffect(() => { loadBatch(); }, [batchFiles, loadBatch]);

        // --- exams ---
        const ready = batchFiles.length > 0 && batchFiles.every((f) => data[f] || loadErrors[f]);
        const exams = useMemo(() => {
            if (!ready) return [];
            const lists = batchFiles.filter((f) => data[f]).map((f) => ({ file: f, headers: data[f].headers, rows: data[f].rows }));
            return examGroups(lists.sort((a, b) => b.rows.length - a.rows.length));
        }, [data, batchFiles, ready]);
        const exam = exams.find((g) => g.header === header) || exams.find((g) => g.papers.some((p) => p.header === header)) || null;
        const paperList = exam ? exam.papers.map((p) => p.key).join('\n') : '';
        const papersRef = useRef([]);
        papersRef.current = paperList ? paperList.split('\n').map((key) => ({ key, file: key.slice(0, key.indexOf('|')), header: key.slice(key.indexOf('|') + 1) })) : [];

        // Who did not punch on the exam day. Without an answer nobody is hidden.
        const loadAbsent = useCallback(() => {
            papersRef.current.forEach((p) => {
                api.getAbsent(p.file, p.header).then((names) => {
                    setAbsent((all) => ({ ...all, [p.key]: names ? new Set(names.map((n) => n.toUpperCase())) : null }));
                }).catch(() => {});
            });
        }, [api]);
        useEffect(loadAbsent, [paperList, loadAbsent]);

        useEffect(() => {
            let live = true;
            const papers = papersRef.current;
            setAnswerKeys(Object.fromEntries(papers.map((p) => [p.key, NO_KEY])));
            [...new Set(papers.map((p) => p.header))].forEach((h) => {
                const done = (value) => { if (live) setAnswerKeys((all) => ({ ...all, ...Object.fromEntries(papers.filter((p) => p.header === h).map((p) => [p.key, value])) })); };
                api.getAnswerKey(h, batch).then((ak) => {
                    const sets = parseSets(ak);
                    done({ state: sets.length ? 'ready' : 'none', sets, questionWise: Boolean(sets.length && ak.question_wise) });
                }).catch(() => done({ ...NO_KEY, state: 'error' }));
            });
            return () => { live = false; };
        }, [api, batch, paperList]);

        // The marks of every question, saved from any device.
        const questionWiseList = Object.keys(answerKeys).filter((key) => answerKeys[key].questionWise).join('\n');
        const loadQuestions = useCallback(() => {
            papersRef.current.filter((p) => questionWiseList.split('\n').includes(p.key)).forEach((p) => {
                api.getQuestionMarks(p.file, p.header).then((names) => setQuestionMarks((all) => ({ ...all, [p.key]: names }))).catch(() => {});
            });
        }, [api, questionWiseList]);
        useEffect(loadQuestions, [loadQuestions]);
        useEffect(() => api.subscribe((what, changed) => { if (what !== 'attendance') { loadBatch(changed); loadQuestions(); } loadAbsent(); }), [api, loadBatch, loadQuestions, loadAbsent]);

        useEffect(() => (api.watchAutoSend ? api.watchAutoSend(setAutoSend) : undefined), [api]);

        // --- save queue: saves run one at a time in the background and survive a reload ---
        const publishQueue = useCallback(() => {
            writeLs(LS.queue, queueRef.current);
            setQueue(queueRef.current.map((q) => ({ ...q })));
        }, []);

        const runItem = useCallback((item, force) => {
            item.status = 'saving';
            item.error = '';
            publishQueue();
            chainRef.current = chainRef.current.then(async () => {
                if (!queueRef.current.includes(item)) return;
                try {
                    const fresh = await api.getClassData(item.file);
                    if (!fresh || fresh.error) throw new Error((fresh && fresh.error) || 'No data returned');
                    const fatal = (msg) => Object.assign(new Error(msg), { fatal: true });
                    const col = fresh.headers.indexOf(item.header);
                    if (col < 3) throw fatal('This exam no longer exists in the class.');
                    // Rows move when students are added or synced, so find the student again by name.
                    let found = fresh.rows.map((r, i) => i).filter((i) => String(fresh.rows[i][1] || '').trim() === item.name);
                    if (found.length > 1) found = found.filter((i) => String(fresh.rows[i][2] || '').trim() === item.phone);
                    if (found.length !== 1) throw fatal(found.length ? 'Two students share this name and number.' : 'This student is no longer in the class.');
                    const now = cleanScore(fresh.rows[found[0]][col]);
                    if (!force && !sameScore(now, item.value) && !item.expected.some((v) => sameScore(v, now))) {
                        item.status = 'conflict';
                        item.now = now;
                        publishQueue();
                        return;
                    }
                    const res = await api.writeCell(item.file, found[0], col, item.value, { name: item.name, header: item.header }, item.questions, item.send);
                    if (!res || res.error || res.success === false) throw new Error((res && res.error) || 'The score was not saved.');
                    changeRef.current[item.file] = (changeRef.current[item.file] || 0) + 1;
                    setData((all) => {
                        if (!all[item.file]) return all;
                        const rows = fresh.rows.map((r) => r.slice());
                        const row = rows[found[0]];
                        while (row.length <= col) row.push('');
                        row[col] = item.value;
                        return { ...all, [item.file]: { ...fresh, rows } };
                    });
                    queueRef.current = queueRef.current.filter((q) => q !== item);
                } catch (e) {
                    item.status = 'failed';
                    item.fatal = Boolean(e.fatal);
                    item.error = e.message || String(e);
                }
                publishQueue();
            });
        }, [api, publishQueue]);

        const enqueue = useCallback((item) => {
            const older = queueRef.current.filter((q) => q.id === item.id);
            older.forEach((o) => { item.expected.push(...o.expected, o.value); });
            queueRef.current = [...queueRef.current.filter((q) => q.id !== item.id), item];
            runItem(item, false);
        }, [runItem]);

        const dropItem = (item) => {
            queueRef.current = queueRef.current.filter((q) => q.id !== item.id);
            publishQueue();
            loadBatch([item.file]);
        };
        const liveItem = (item) => queueRef.current.find((q) => q.id === item.id);

        useEffect(() => {
            readLs(LS.queue, []).forEach((item) => { queueRef.current.push(item); });
            queueRef.current.forEach((item) => { if (item.status !== 'conflict') runItem(item, false); });
            publishQueue();
            const retry = () => queueRef.current.filter((q) => q.status === 'failed' && !q.fatal).forEach((q) => runItem(q, false));
            const timer = setInterval(retry, 10000);
            window.addEventListener('online', retry);
            return () => { clearInterval(timer); window.removeEventListener('online', retry); };
        }, [runItem, publishQueue]);

        // --- students ---
        const everyone = useMemo(() => {
            if (!exam) return [];
            const waiting = new Map(queue.map((q) => [q.id, q.value]));
            return exam.papers.flatMap((paper) => {
            const { file, header, key } = paper;
            const { headers, rows, improvement_metadata: improvement } = data[file];
            const away = absent[key];
            const col = headers.indexOf(header);
            const meta = (improvement && improvement.student_scores_meta) || {};
            return rows.map((r, i) => {
                const name = String(r[1] || '').trim();
                const phone = String(r[2] || '').trim();
                const id = [file, header, name, phone].join('|');
                const imp = paper.improvement && meta[name] ? meta[name][header] : null;
                const score = waiting.has(id) ? waiting.get(id) : cleanScore(r[col]);
                return {
                    id, name, phone, paper, group: paper === exam.main ? '' : groupOf(file) || batch, no: String(r[0] || i + 1).trim(), starts: startsOf(name),
                    score,
                    away: Boolean(away && score === '' && away.has(name.toUpperCase())),     // a mark proves the student was there
                    max: imp && imp.max_score > 0 ? imp.max_score : paper.max,
                    registered: imp ? Boolean(imp.is_registered && imp.max_score > 0) : undefined,
                };
            });
            }).filter((s) => s.name).sort((a, b) => a.name.localeCompare(b.name));
        }, [data, exam, batch, queue, absent]);
        const papersToSend = useMemo(() => (exam ? exam.papers.map((p) => ({ file: p.file, header: p.header })) : []), [exam]);
        const awayCount = everyone.filter((s) => s.away).length;
        const students = useMemo(() => (showAbsent ? everyone : everyone.filter((s) => !s.away)), [everyone, showAbsent]);

        const pending = useMemo(() => students.filter((s) => s.score === ''), [students]);
        const pool = filter === 'pending' ? pending : students;
        const letters = mode === 'letters';
        const prefix = path.length ? path[path.length - 1] : '';

        const [results, hiddenHits] = useMemo(() => {
            if (letters) {
                return [prefix ? byLetters(pool, prefix) : pool, []];
            }
            const q = query.trim().toUpperCase();
            if (!q) return [pool, []];
            // Absent students are found too, in case somebody forgot to punch, but listed last.
            const split = (found) => [found.filter((s) => showAbsent || !s.away), found.filter((s) => !showAbsent && s.away)];
            return split(byText(everyone, q));      // typing always searches everyone
        }, [letters, pool, prefix, query, everyone, showAbsent]);

        const searching = letters ? prefix !== '' : query.trim().length >= 2;
        const active = everyone.find((s) => s.id === selected) || (!selected && searching && results.length === 1 && !hiddenHits.length ? results[0] : null);

        // --- actions ---
        const startSearch = (focus) => {
            setArming(null);
            setSelected('');
            setQuery('');
            setPath([]);
            if (scrollRef.current) scrollRef.current.scrollTop = 0;
            // Must happen inside the tap itself, or phones will not open the keyboard.
            if (focus && !letters && searchRef.current) searchRef.current.focus();
        };
        const openStudent = (id) => {
            setArming(null);
            setSelected(id);
            setQuery('');
            if (searchRef.current) searchRef.current.blur();
            if (scrollRef.current) scrollRef.current.scrollTop = 0;
        };
        const keepRecord = (s, rec) => {
            const all = marksRef.current;
            const examKey = s.paper.key;
            const forExam = { ...((all[examKey] && all[examKey].students) || {}), [s.id]: rec };
            marksRef.current = { ...all, [examKey]: { at: Date.now(), students: forExam } };
            const recent = Object.entries(marksRef.current).sort((a, b) => b[1].at - a[1].at).slice(0, 20);
            marksRef.current = Object.fromEntries(recent);
            writeLs(LS.marks, marksRef.current);
        };
        const recordOf = (s) => {
            const e = marksRef.current[s.paper.key];
            return e ? e.students[s.id] : null;
        };
        const keyFor = (s) => answerKeys[s.paper.key] || NO_KEY;
        const marksKey = (sets, set) => `${set}:${sets[set].questions.length}`;       // as in StudentCard
        // Unsaved marks on this phone first, then the marks saved from any device while they add up to the score.
        const recordFor = (s) => {
            const own = recordOf(s);
            const { sets } = keyFor(s);
            const saved = (questionMarks[s.paper.key] || {})[s.name.toUpperCase()];
            const set = saved ? sets.findIndex((x) => x.key === saved.set) : -1;
            if ((own && own.saved === null) || set < 0 || sets[set].questions.length !== saved.marks.length
                || !sameScore(fmt(saved.marks.reduce((sum, m) => sum + m, 0)), s.score)) return own;
            return { set, marks: { [marksKey(sets, set)]: { ...saved.marks } }, manual: null, saved: s.score };
        };
        // quick: full marks by a double tap. Its card goes out also while auto send is off, and the message offers Undo.
        const swipeExam = `${batch}|${exam ? exam.header : ''}`;
        const swipeSig = (s) => `${s.paper.header}|${fmt(s.max)}`;           // papers with another maximum have their own preset
        const presetOf = (s, side) => (((swipes[swipeExam] || {})[side]) || {})[swipeSig(s)];
        const swipeText = (side) => [...new Set(Object.values((swipes[swipeExam] || {})[side] || {}).map((p) => p.value))].join(' · ');
        const storeSwipes = (side, presets) => {
            const all = { ...swipes, [swipeExam]: { ...swipes[swipeExam], at: Date.now(), [side]: presets } };
            const recent = Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 20));
            setSwipes(recent);
            writeLs(LS.swipes, recent);
        };
        // A swipe never replaces a mark. The first one on a side opens the student, and the score saved there becomes the preset.
        const swipeStudent = (s, side) => {
            const { state, sets } = keyFor(s);
            doubledRef.current = performance.now();
            const preset = presetOf(s, side);
            if (!preset) { openStudent(s.id); setArming({ id: s.id, side }); return; }
            if (s.score !== '' || s.registered === false || state === 'loading' || (s.max > 0 && Number(preset.value) > s.max)) { openStudent(s.id); return; }
            const set = preset.marks ? sets.findIndex((x) => x.key === preset.set && x.questions.length === preset.marks.length) : -1;
            const rec = set >= 0 ? { set, marks: { [marksKey(sets, set)]: { ...preset.marks } }, manual: null }
                : { set: Math.min(lastSet, Math.max(0, sets.length - 1)), marks: {}, manual: preset.value };     // the key has changed: the total only
            save(s, preset.value, rec, false, !query.trim() && !path.length, true);
        };
        // quick: its card goes out also while auto send is off. undoable: the message offers Undo.
        const save = (student, value, rec, quick, stay, undoable) => {
            const { file, header } = student.paper;
            const { sets, questionWise } = keyFor(student);
            const before = recordOf(student);
            keepRecord(student, { ...rec, saved: value });
            setLastSet(rec.set);
            const side = arming && arming.id === student.id && value !== 'A' ? arming.side : '';
            if (side) {
                const marks = rec.manual === null && sets.length
                    ? sets[rec.set].questions.map((_, i) => (rec.marks[marksKey(sets, rec.set)] || {})[i] || 0) : null;
                storeSwipes(side, { ...(swipes[swipeExam] || {})[side], [swipeSig(student)]: { value, marks, set: marks ? sets[rec.set].key : '' } });
                setArming(null);
            }
            // A question without a tick counts 0, as in the total.
            const questions = questionWise && rec.manual === null && value !== 'A'
                ? { set: sets[rec.set].key, marks: sets[rec.set].questions.map((_, i) => (rec.marks[marksKey(sets, rec.set)] || {})[i] || 0) } : undefined;
            enqueue({ questions, send: quick, id: student.id, file, header, name: student.name, phone: student.phone, value, expected: [student.score], status: 'saving', error: '' });
            setToast({ id: student.id, text: `${student.name}: ${value === 'A' ? 'Absent' : student.paper.max > 0 ? `${value} / ${fmt(quick || undoable ? student.max : student.paper.max)}` : value}${side ? ` · swipe ${side} set` : ''}`, undo: (quick || undoable) && { student, value, before } });
            if (!stay) startSearch(true);
            if (Number(value) > 0 && student.phone.replace(/\D/g, '').length < 10 && !skippedRef.current.has(`${file}|${student.name}`)) {
                Promise.resolve(api.sendsCards && !(quick && api.sending) ? api.sendsCards() : true).then((sends) => { if (sends) setAsking({ file, name: student.name }); }).catch(() => {});
            }
        };
        const fullMarks = (s, setNo, stay) => {
            const { state, sets } = keyFor(s);
            if (s.score !== '' || !(s.max > 0) || s.registered === false || state === 'loading') { openStudent(s.id); return; }
            doubledRef.current = performance.now();
            const set = Math.min(setNo, Math.max(0, sets.length - 1));
            const marks = sets.length ? sets[set].questions.map(questionMax) : [];
            const whole = marks.length > 0 && sameScore(fmt(marks.reduce((sum, m) => sum + m, 0)), fmt(s.max));      // not with "answer any 5"
            save(s, fmt(s.max), { set, marks: whole ? { [marksKey(sets, set)]: { ...marks } } : {}, manual: whole ? null : fmt(s.max) }, true, stay);
        };
        const undoFullMarks = ({ student, value, before }) => {
            keepRecord(student, before);
            enqueue({ id: student.id, file: student.paper.file, header: student.paper.header, name: student.name, phone: student.phone, value: '', expected: [value], status: 'saving', error: '' });
            setAsking(null);
            setToast(null);
        };
        const tapStudent = (e, s) => {
            if (e.timeStamp - doubledRef.current < 500) return;
            if (s.score !== '') openStudent(s.id);
            else onTap(e, s.id, () => openStudent(s.id), () => fullMarks(s, lastSet, !query.trim() && !path.length));
        };
        const closeAsking = (skipped) => {
            if (skipped) skippedRef.current.add(`${asking.file}|${asking.name}`);
            setAsking(null);
            if (!letters && searchRef.current) searchRef.current.focus();
        };
        const saveNumber = async (phone) => {
            await chainRef.current;         // the mark first: it finds the student by name and number
            const res = await api.savePhone(asking.file, asking.name, phone);
            if (!res || res.error || res.success === false) throw new Error((res && res.error) || 'The number was not saved.');
            setToast({ id: '', text: `Number saved: ${asking.name}` });
            closeAsking(false);
            loadBatch([asking.file]);
        };
        useEffect(() => {
            if (!toast) return undefined;
            const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 5000);      // the card waits 10 seconds
            return () => clearTimeout(t);
        }, [toast]);

        const pick = (next, step) => {
            if (next.batch !== batch) { setData({}); setLoadErrors({}); setLastSet(0); }
            setSetup(next);
            writeLs(LS.setup, next);
            setChoosing(step);
            startSearch(false);
        };
        const switchAbsent = () => { writeLs(LS.showAbsent, !showAbsent); setShowAbsent(!showAbsent); setPath([]); };
        const switchMode = () => {
            const next = letters ? 'type' : 'letters';
            setMode(next);
            writeLs(LS.mode, next);
            setSelected('');
            setQuery('');
            setPath([]);
        };

        const errors = (what) => batchFiles.filter((f) => loadErrors[f]).map((f) => (
            <div key={f} className="se-error">Couldn't {what} {`${batch} ${groupOf(f)}`.trim()}. {loadErrors[f]}<button type="button" onClick={() => loadClass(f)}>Try again</button></div>
        ));

        // --- class and exam pickers ---
        if (choosing === 'class' || !batch) {
            return (
                <div className="se-root"><div className="se-scroll">
                    <header className="se-pick-head">
                        {(batch || onExit) && <button type="button" className="se-icon-btn" aria-label="Back" onClick={() => (batch ? setChoosing(header ? '' : 'exam') : onExit())}><Icon d={BACK} /></button>}
                        <h1>Which class?</h1>
                        {api.wifiLink && <WifiLink api={api} />}
                    </header>
                    {loadErrors.files && <div className="se-error">Couldn't load classes. {loadErrors.files}<button type="button" onClick={loadFiles}>Try again</button></div>}
                    {!files && !loadErrors.files && <p className="se-note">Loading classes…</p>}
                    <div className="se-classes">
                        {batches.map((b) => (
                            <button key={b} type="button" aria-pressed={b === batch} onClick={() => pick({ batch: b, header: '', files: files.filter((f) => baseClass(f) === b) }, 'exam')}>{b}</button>
                        ))}
                    </div>
                    {files && files.length > 0 && <ReportButton api={api} files={files} label="Latest exam reports of all classes (ZIP)" />}
                    {onFull && <button type="button" className="se-full" onClick={onFull}>Open the full dashboard</button>}
                </div></div>
            );
        }

        if (choosing === 'exam' || !header || (ready && !exam)) {
            return (
                <div className="se-root"><div className="se-scroll">
                    <header className="se-pick-head">
                        <button type="button" className="se-icon-btn" aria-label="Back to classes" onClick={() => setChoosing('class')}><Icon d={BACK} /></button>
                        <h1>{batch}: which exam?</h1>
                    </header>
                    {errors('load')}
                    {ready && exams.length > 0 && <ReportButton key={batch} api={api} files={batchFiles} label={`Latest exam report of ${batch} (ZIP)`} />}
                    {!ready && <p className="se-note">Loading exams…</p>}
                    {ready && exams.length === 0 && !batchFiles.some((f) => loadErrors[f]) && <p className="se-note">This class has no exams yet. Add one from the main dashboard.</p>}
                    <ul className="se-exams">
                        {exams.map((e) => (
                            <li key={e.header}>
                                <button type="button" aria-pressed={e === exam} onClick={() => pick({ ...setup, header: e.header }, '')}>
                                    <span><b>{examLabel(e.main)}</b><small>{e.main.kind}, out of {fmt(e.main.max)}{e.papers.filter((p) => p !== e.main && (p.subject !== e.main.subject || p.max !== e.main.max)).map((p) => ` · ${groupOf(p.file) || batch}: ${p.subject} ${fmt(p.max)}`).join('')}</small></span>
                                    <span className={`se-count${e.entered >= e.total ? ' is-done' : ''}`}>{e.entered}/{e.total}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div></div>
            );
        }

        const problems = queue.filter((q) => q.status !== 'saving');
        const saving = queue.length - problems.length;
        const entered = students.length - pending.length;

        return (
            <div className="se-root">
                <header className="se-top">
                    <div className="se-top-row">
                        <button type="button" className="se-where" onClick={() => setChoosing('class')} aria-label="Change class"><b>{batch}</b></button>
                        <button type="button" className="se-where is-exam" onClick={() => setChoosing('exam')} aria-label="Change exam">{exam ? examLabel(exam.main) : '…'}</button>
                        <SendingChip status={autoSend} onOpen={api.sending ? () => setSendOpen(true) : null} />
                        <span className="se-progress" role="status">{saving > 0 ? `Saving ${saving}…` : `${entered}/${students.length}`}</span>
                    </div>
                    <div className="se-bar"><i style={{ width: `${students.length ? (entered / students.length) * 100 : 0}%` }} /></div>
                    <div className="se-search">
                        {letters ? (
                            <button type="button" className="se-search-box is-button" onClick={() => startSearch(false)}>{active ? 'Next student' : prefix ? 'Tap the next letter' : 'Tap the first letter'}</button>
                        ) : (
                            <label className="se-search-box">
                                <Icon d={SEARCH} />
                                <input
                                    ref={searchRef} type="text" value={query} placeholder="Name or number" aria-label="Search student"
                                    autoComplete="off" autoCorrect="off" autoCapitalize="characters" spellCheck="false" enterKeyHint="go"
                                    onChange={(e) => { setQuery(e.target.value); setSelected(''); }}
                                    onKeyDown={(e) => { if (e.key === 'Enter' && query.trim() && results[0]) openStudent(results[0].id); }}
                                />
                                {query && <button type="button" onClick={() => startSearch(true)} aria-label="Clear search"><Icon d={CLOSE} size={18} /></button>}
                            </label>
                        )}
                        {['left', 'right'].map((side) => swipeText(side) && (
                            <button key={side} type="button" className="se-preset" title={`Reset swipe ${side}`} aria-label={`Reset swipe ${side}, ${swipeText(side)}`} onClick={() => storeSwipes(side, {})}>
                                {side === 'left' ? '←' : '→'} <b>{swipeText(side)}</b>
                                <Icon d={CLOSE} size={12} />
                            </button>
                        ))}
                        <button type="button" className="se-mode" aria-pressed={letters} onClick={switchMode} aria-label="Pick names letter by letter">ABC</button>
                    </div>
                </header>

                <div className="se-scroll" ref={scrollRef}>
                    {problems.map((p) => (
                        <div key={p.id} className="se-error" role="alert">
                            {p.status === 'conflict' ? (
                                <React.Fragment>
                                    <span><b>{p.name}</b> now has {p.now === '' ? 'no score' : p.now === 'A' ? 'absent' : p.now}, changed on another device. You entered {p.value}.</span>
                                    <button type="button" onClick={() => runItem(liveItem(p), true)}>Use {p.value}</button>
                                    <button type="button" onClick={() => dropItem(p)}>Keep {p.now === '' ? 'blank' : p.now}</button>
                                </React.Fragment>
                            ) : (
                                <React.Fragment>
                                    <span><b>{p.name}: {p.value}</b> isn't saved. {p.error}</span>
                                    <button type="button" onClick={() => runItem(liveItem(p), false)}>Try again</button>
                                    <button type="button" onClick={() => dropItem(p)}>Discard</button>
                                </React.Fragment>
                            )}
                        </div>
                    ))}
                    {errors('refresh')}

                    {!ready ? <p className="se-note">Loading students…</p> : active ? (
                        <StudentCard
                            key={`${active.id}|${keyFor(active).state}|${Boolean(questionMarks[active.paper.key])}`}
                            student={active} swipeSide={arming && arming.id === active.id ? arming.side : ''} exam={active.paper} sets={keyFor(active).sets} keyState={keyFor(active).state} questionWise={keyFor(active).questionWise}
                            record={recordFor(active)} defaultSet={lastSet}
                            onRecord={(rec) => keepRecord(active, rec)}
                            onTouch={() => { if (selected !== active.id) setSelected(active.id); }}
                            onSave={(value, rec) => save(active, value, rec)}
                            onFullMarks={(set) => fullMarks(active, set)}
                            onSkip={() => startSearch(true)}
                            onClose={() => startSearch(false)}
                        />
                    ) : (
                        <React.Fragment>
                            {(letters || !query.trim()) && (
                                <div className="se-filters">
                                <div className="se-seg se-filter" role="group" aria-label="Which students to list">
                                    <button type="button" aria-pressed={filter === 'pending'} onClick={() => { setFilter('pending'); setPath([]); }}>Not entered ({pending.length})</button>
                                    <button type="button" aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setPath([]); }}>All ({students.length})</button>
                                </div>
                                {awayCount > 0 && <button type="button" className="se-chip" aria-pressed={!showAbsent} onClick={switchAbsent}>{showAbsent ? 'Hide' : 'Hidden:'} {awayCount} absent</button>}
                                </div>
                            )}
                            {letters && pool.length > 0 && <LetterPicker students={pool} path={path} onPath={setPath} />}
                            {results.length + hiddenHits.length === 0 && (
                                <p className="se-note">
                                    {query.trim() ? `No student matches "${query.trim()}".` : filter === 'pending' && students.length ? 'Every score is entered for this exam.' : 'No students in this class.'}
                                </p>
                            )}
                            <ul className="se-list">
                                {[...results, ...hiddenHits].map((s) => {
                                    const rec = recordOf(s);
                                    const draft = rec && rec.saved === null;
                                    return (
                                        <SwipeRow
                                            key={s.id} onSwipe={(side) => swipeStudent(s, side)}
                                            labels={Object.fromEntries(['left', 'right'].map((side) => [side, !presetOf(s, side) ? 'Set score' : s.score !== '' ? 'Open' : `Give ${presetOf(s, side).value}`]))}
                                        >
                                            <button type="button" onClick={(e) => tapStudent(e, s)}>
                                                <span className="se-no">{s.no}</span>
                                                <span className="se-name">{s.name}</span>
                                                {s.group && <span className="se-group">{s.group}</span>}
                                                {draft && <span className="se-draft">Not saved</span>}
                                                {s.away && <span className="se-away">No punch that day</span>}
                                                {s.score !== '' && <span className="se-score">{s.score === 'A' ? 'Absent' : s.score}</span>}
                                            </button>
                                        </SwipeRow>
                                    );
                                })}
                            </ul>
                        </React.Fragment>
                    )}
                </div>

                {toast && !active && !problems.some((p) => p.id === toast.id) && (
                    <div className="se-toast" role="status">
                        <span>{toast.text}</span>
                        {toast.undo ? <button type="button" onClick={() => undoFullMarks(toast.undo)}>Undo</button>
                            : toast.id && <button type="button" onClick={() => { openStudent(toast.id); setToast(null); }}>Edit</button>}
                    </div>
                )}
                {sendOpen && autoSend && !asking && <SendSheet sending={api.sending} status={autoSend} papers={papersToSend} onStatus={setAutoSend} onNumber={setAsking} onClose={() => setSendOpen(false)} />}
                {api.sending && autoSend && autoSend.calibrate && <SendButtonPicker key={autoSend.calibrate} sending={api.sending} task={autoSend.calibrate} />}
                {asking && <NumberSheet key={asking.name} student={asking} onSave={saveNumber} onClose={() => closeAsking(true)} />}
            </div>
        );
    };
})();
