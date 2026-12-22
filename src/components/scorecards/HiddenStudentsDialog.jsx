import React from 'react';
import * as MaterialUI from '@mui/material';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

// Students kept out of every list, and students who are in score entry but not on the attendance sheet of their class.
window.HiddenStudentsDialog = function HiddenStudentsDialog({ open, onClose }) {
    const { useState, useEffect } = React;
    const { Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, Button, TextField, Alert } = MaterialUI;

    const [lists, setLists] = useState(null);
    const [search, setSearch] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const run = async (call) => {
        setBusy(true);
        setError('');
        try {
            const res = await call();
            if (!res || !res.success) throw new Error((res && res.error) || 'No answer');
            setLists({ hidden: res.hidden, missing: res.missing });
        } catch (err) {
            setError('That did not work: ' + err.message);
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => { if (open) { setSearch(''); run(() => window.api.getHiddenStudents()); } }, [open]);

    const move = (students, hide) => {
        if (students.length > 1 && !window.confirm(`${hide ? 'Hide' : 'Restore'} these ${students.length} students?`)) return;
        run(() => window.api.setStudentsHidden(students.map(({ file, name }) => ({ file, name })), hide));
    };

    const section = (title, note, all, hide) => {
        const shown = all.filter(s => `${s.name} ${s.file}`.toLowerCase().includes(search.trim().toLowerCase()));
        const word = hide ? 'Hide' : 'Restore';
        return (
            <Box component="section" aria-label={title} sx={{ mb: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography component="h3" sx={{ fontSize: 14.5, fontWeight: 800 }}>{title} ({all.length})</Typography>
                        <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>{note}</Typography>
                    </Box>
                    {shown.length > 1 && (
                        <Button size="small" variant="outlined" disabled={busy} onClick={() => move(shown, hide)}
                            sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                            {word} all {shown.length}
                        </Button>
                    )}
                </Box>
                {shown.map(s => {
                    const exam = s.exam.replace(/^[*#^]+/, '').match(/^(.*) ([\d.]+)$/);
                    return (
                        <Box key={`${s.file} ${s.name}`} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 0.75, borderTop: '1px solid rgba(0,0,0,0.08)' }}>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography sx={{ fontSize: 13.5, fontWeight: 700, overflowWrap: 'anywhere' }}>{s.name}</Typography>
                                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                                    {s.file.replace(/\.csv$/i, '').replace(/_/g, ' ')} · {exam ? `last exam ${exam[1]}: ${s.score === 'A' ? 'absent' : `${s.score}/${exam[2]}`}` : 'no marks'}
                                </Typography>
                            </Box>
                            <Button size="small" disabled={busy} onClick={() => move([s], hide)} aria-label={`${word} ${s.name}`}
                                sx={{ textTransform: 'none', fontWeight: 700 }}>{word}</Button>
                        </Box>
                    );
                })}
                {shown.length === 0 && <Typography sx={{ fontSize: 13, color: 'text.secondary', py: 1 }}>{all.length ? 'No name matches the search.' : 'Nobody.'}</Typography>}
            </Box>
        );
    };

    return (
        <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
            <DialogTitle sx={{ fontSize: 17, fontWeight: 800 }}>Hidden students</DialogTitle>
            <DialogContent>
                <TextField size="small" fullWidth label="Search name or class" value={search} onChange={e => setSearch(e.target.value)}
                    sx={{ mt: 1, mb: 2 }} />
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                {!lists && !error && <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>Loading…</Typography>}
                {lists && section('Hidden', 'Not in any list, report or message. Their marks are kept.', lists.hidden, false)}
                {lists && section('Not on the attendance sheet', 'Still shown in the lists.', lists.missing, true)}
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
                <Button onClick={onClose} sx={{ textTransform: 'none', fontWeight: 700 }}>Close</Button>
            </DialogActions>
        </Dialog>
    );
};

export default window.HiddenStudentsDialog;
