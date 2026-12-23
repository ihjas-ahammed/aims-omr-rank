import React from 'react';
import * as MaterialUI from '@mui/material';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

window.AnswerKeyJsonSection = function AnswerKeyJsonSection({
    value = '',
    onChange,
    required = true,
    existingPdfRelPath = '',
    existingPdfRelPaths = [],
    loadingExisting = false
}) {
    const { useState, useEffect, useMemo, useRef } = React;
    const {
        Box, Typography, Button, Chip, TextField, Alert, CircularProgress, Select, MenuItem, Switch, FormControlLabel
    } = MaterialUI;

    const [promptCopied, setPromptCopied] = useState(false);
    const [showPromptPreview, setShowPromptPreview] = useState(false);
    const [generatingAi, setGeneratingAi] = useState(false);
    const [generatingCount, setGeneratingCount] = useState(0);
    const [aiError, setAiError] = useState('');
    const [models, setModels] = useState([]);
    const [selectedModel, setSelectedModel] = useState('');
    const fileInputRef = useRef(null);

    const attachedRelPaths = useMemo(() => {
        const list = Array.isArray(existingPdfRelPaths) ? existingPdfRelPaths.filter(Boolean) : [];
        if (existingPdfRelPath && !list.includes(existingPdfRelPath)) list.unshift(existingPdfRelPath);
        return list;
    }, [existingPdfRelPath, existingPdfRelPaths]);

    useEffect(() => {
        let mounted = true;
        if (window.api?.getModels) {
            window.api.getModels().then(res => {
                if (!mounted) return;
                if (res?.models?.length) setModels(res.models);
                if (res?.saved) setSelectedModel(res.saved);
            }).catch(() => {});
        }
        return () => { mounted = false; };
    }, []);

    const parseResult = useMemo(() => {
        return window.parseAnswerKeyJsonInput
            ? window.parseAnswerKeyJsonInput(value)
            : { valid: false, error: '', parsed: null, meta: null };
    }, [value]);

    // Question-wise valuation is a setting inside the answer key. It is on for a new key and stays on when another key
    // is pasted. An older key without the setting keeps it off.
    const [questionWiseChosen, setQuestionWiseChosen] = useState(true);
    const questionWise = parseResult.valid ? Boolean(parseResult.parsed.question_wise) : questionWiseChosen;

    const emitChange = (nextText) => {
        const parse = window.parseAnswerKeyJsonInput || (() => ({ valid: false, error: '', parsed: null, meta: null }));
        let res = parse(nextText);
        if (questionWise) setQuestionWiseChosen(true);
        // Switched off is written too, or the exam would be saved with the default.
        if ((questionWise || !questionWiseChosen) && res.valid && res.parsed.question_wise === undefined) {
            nextText = JSON.stringify({ question_wise: questionWise, ...res.parsed }, null, 2);
            res = parse(nextText);
        }
        onChange && onChange(nextText, res);
    };

    const switchQuestionWise = (on) => {
        setQuestionWiseChosen(on);
        if (!parseResult.valid) return;
        const nextText = JSON.stringify({ question_wise: on, ...parseResult.parsed, question_wise: on }, null, 2);
        onChange && onChange(nextText, window.parseAnswerKeyJsonInput(nextText));
    };

    const handleCopyValuationPrompt = async () => {
        const promptText = window.AIMS_VALUATION_PROMPT || '';
        try {
            await navigator.clipboard.writeText(promptText);
            setPromptCopied(true);
            setTimeout(() => setPromptCopied(false), 2500);
        } catch (err) {
            window.prompt('Copy Valuation Scheme Prompt:', promptText);
        }
    };

    const handlePasteClipboard = async () => {
        try {
            const clip = await navigator.clipboard.readText();
            if (clip) emitChange(clip);
        } catch (err) {
            // Browser denied clipboard read; user can paste directly
        }
    };

    const runGenAi = async ({ files = null, pdfRelPaths = [] }) => {
        const cnt = (files && files.length) || (pdfRelPaths && pdfRelPaths.length) || 1;
        setGeneratingCount(cnt);
        setGeneratingAi(true);
        setAiError('');
        try {
            const res = await window.api.generateAnswerKeyJson({
                files,
                pdfRelPaths,
                modelName: selectedModel
            });
            if (res.success && res.answer_key) {
                emitChange(JSON.stringify(res.answer_key, null, 2));
            } else {
                setAiError(res.error || 'Failed to generate Answer Key JSON with Gemini AI.');
            }
        } catch (err) {
            setAiError(err.message || 'Error calling Gemini AI.');
        } finally {
            setGeneratingAi(false);
            setGeneratingCount(0);
        }
    };

    const handlePdfPicked = (e) => {
        const picked = e.target.files ? Array.from(e.target.files) : [];
        e.target.value = '';
        if (picked.length === 0) return;
        runGenAi({ files: picked });
    };

    return (
        <Box sx={{ p: 1.5, bgcolor: 'rgba(124,58,237,0.04)', border: '1px solid rgba(124,58,237,0.2)', borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: 1.15 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Box>
                    <Typography sx={{ fontSize: 11.5, fontWeight: 800, color: '#6d28d9', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                        Valuation Scheme & Answer Key JSON {required ? '*' : '(Optional)'}
                    </Typography>
                    <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                        Generate directly with Gemini AI from a PDF (not stored) OR copy prompt & paste JSON below.
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setShowPromptPreview(p => !p)}
                        sx={{ textTransform: 'none', fontSize: 11, fontWeight: 700, borderColor: 'rgba(124,58,237,0.35)', color: '#6d28d9', borderRadius: '6px' }}
                    >
                        {showPromptPreview ? 'Hide Prompt' : 'Preview'}
                    </Button>
                    <Button
                        size="small"
                        variant="outlined"
                        onClick={handleCopyValuationPrompt}
                        sx={{
                            textTransform: 'none',
                            fontSize: 11,
                            fontWeight: 700,
                            borderColor: promptCopied ? '#10ac84' : 'rgba(124,58,237,0.45)',
                            color: promptCopied ? '#0d9470' : '#6d28d9',
                            borderRadius: '6px'
                        }}
                    >
                        {promptCopied ? '✓ Prompt Copied!' : 'Copy Prompt'}
                    </Button>
                </Box>
            </Box>

            <Box sx={{ px: 1.25, py: 0.75, bgcolor: questionWise ? 'rgba(124,58,237,0.12)' : '#fff', borderRadius: '8px', border: '1px solid rgba(124,58,237,0.25)' }}>
                <FormControlLabel
                    sx={{ m: 0, width: '100%', justifyContent: 'space-between', gap: 1 }}
                    labelPlacement="start"
                    disabled={loadingExisting}
                    control={<Switch checked={questionWise} onChange={e => switchQuestionWise(e.target.checked)} color="secondary" />}
                    label={
                        <Box>
                            <Typography sx={{ fontSize: 13, fontWeight: 700 }}>Question-wise valuation</Typography>
                            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>Opens in Adaptive+ and saves the marks of every question.</Typography>
                        </Box>
                    }
                />
            </Box>

            {/* Built-in Gemini AI Generator Bar */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', p: 1, bgcolor: 'rgba(255,255,255,0.85)', borderRadius: '8px', border: '1px solid rgba(124,58,237,0.15)' }}>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    style={{ display: 'none' }}
                    onChange={handlePdfPicked}
                />
                <Button
                    size="small"
                    variant="contained"
                    disabled={generatingAi}
                    onClick={() => fileInputRef.current && fileInputRef.current.click()}
                    startIcon={generatingAi ? <CircularProgress size={13} color="inherit" /> : null}
                    sx={{
                        textTransform: 'none',
                        fontSize: 11.5,
                        fontWeight: 700,
                        bgcolor: '#7c3aed',
                        '&:hover': { bgcolor: '#6d28d9' },
                        borderRadius: '6px',
                        boxShadow: 'none'
                    }}
                >
                    {generatingAi ? `Generating (${generatingCount} PDF${generatingCount > 1 ? 's' : ''})...` : '✨ Upload PDF(s) & Generate with AI'}
                </Button>

                {attachedRelPaths.length > 0 && (
                    <Button
                        size="small"
                        variant="outlined"
                        disabled={generatingAi}
                        onClick={() => runGenAi({ pdfRelPaths: attachedRelPaths })}
                        sx={{
                            textTransform: 'none',
                            fontSize: 11.5,
                            fontWeight: 700,
                            borderColor: 'rgba(16,172,132,0.45)',
                            color: '#0d9470',
                            borderRadius: '6px'
                        }}
                    >
                        {`✨ Generate from Attached PDF${attachedRelPaths.length > 1 ? `s (${attachedRelPaths.length} Sets)` : ''}`}
                    </Button>
                )}

                {models.length > 0 && (
                    <Select
                        size="small"
                        value={selectedModel}
                        onChange={e => setSelectedModel(e.target.value)}
                        disabled={generatingAi}
                        sx={{ ml: 'auto', height: 28, fontSize: 11, minWidth: 150, bgcolor: '#fff' }}
                    >
                        {models.map(m => (
                            <MenuItem key={m} value={m} sx={{ fontSize: 11.5 }}>{m}</MenuItem>
                        ))}
                    </Select>
                )}
            </Box>

            {aiError && (
                <Alert severity="error" sx={{ py: 0.25, fontSize: 11.5 }}>{aiError}</Alert>
            )}

            {showPromptPreview && (
                <Box sx={{ p: 1.25, bgcolor: '#1e1e2e', color: '#e2e8f0', borderRadius: '8px', fontSize: 11, fontFamily: 'monospace', whiteSpace: 'pre-wrap', maxHeight: 150, overflowY: 'auto' }}>
                    {window.AIMS_VALUATION_PROMPT}
                </Box>
            )}

            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', textTransform: 'uppercase' }}>
                    Answer Key JSON {loadingExisting ? '(Loading from DB...)' : ''}
                </Typography>
                <Button
                    size="small"
                    onClick={handlePasteClipboard}
                    sx={{ textTransform: 'none', fontSize: 11, fontWeight: 700, color: '#2563c4', py: 0, minHeight: 22 }}
                >
                    Paste from Clipboard
                </Button>
            </Box>

            <TextField
                multiline
                minRows={4}
                maxRows={8}
                fullWidth
                disabled={loadingExisting || generatingAi}
                placeholder='{"exam_type": "DAILY EXAMS", "subjects": "PHY", "max_score": 15, "questions": [...]}'
                value={value}
                onChange={e => emitChange(e.target.value)}
                sx={{
                    '& .MuiOutlinedInput-root': {
                        fontFamily: 'monospace',
                        fontSize: 11.5,
                        bgcolor: '#fff',
                        borderRadius: '8px'
                    }
                }}
            />

            {value.trim() && parseResult.error && (
                <Alert severity="error" sx={{ py: 0.25, fontSize: 11.5 }}>
                    {parseResult.error}
                </Alert>
            )}

            {parseResult.valid && parseResult.meta && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, alignItems: 'center', pt: 0.25 }}>
                    {parseResult.meta.setNames && parseResult.meta.setNames.length > 0 && (
                        <Chip size="small" label={`✓ ${parseResult.meta.setNames.length} Set${parseResult.meta.setNames.length > 1 ? 's' : ''} (${parseResult.meta.setNames.join(', ')})`} sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: 'rgba(16,172,132,0.16)', color: '#0d9470' }} />
                    )}
                    <Chip size="small" label={`✓ ${parseResult.meta.questionCount} Questions`} sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: 'rgba(16,172,132,0.12)', color: '#0d9470' }} />
                    {parseResult.meta.subjects && (
                        <Chip size="small" label={`Subject: ${parseResult.meta.subjects}`} sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: 'rgba(37,99,196,0.1)', color: '#2563c4' }} />
                    )}
                    {parseResult.meta.maxScore && (
                        <Chip size="small" label={`Max Score: ${parseResult.meta.maxScore}`} sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: 'rgba(37,99,196,0.1)', color: '#2563c4' }} />
                    )}
                    <Chip size="small" label={parseResult.meta.isModelAlias ? 'Model → CUMULATIVE EXAMS' : parseResult.meta.examType} sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: 'rgba(124,58,237,0.12)', color: '#6d28d9' }} />
                </Box>
            )}
        </Box>
    );
};

export default window.AnswerKeyJsonSection;
