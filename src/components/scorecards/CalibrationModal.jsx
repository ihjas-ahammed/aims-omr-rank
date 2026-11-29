import React from 'react';
import * as MaterialUI from '@mui/material';
if (typeof window !== 'undefined') {
  window.React = React;
  window.MaterialUI = MaterialUI;
}

window.CalibrationModal = function CalibrationModal({ image, onCoordinateSelected }) {
    const { useState } = React;
    const { Dialog, DialogTitle, DialogContent, DialogActions, Typography, Box, Button } = MaterialUI;
    const [coords, setCoords] = useState(null);
    
    const handleImageClick = (e) => {
        const rect = e.target.getBoundingClientRect();
        const scaleX = e.target.naturalWidth / rect.width;
        const scaleY = e.target.naturalHeight / rect.height;
        
        const x = Math.round((e.clientX - rect.left) * scaleX);
        const y = Math.round((e.clientY - rect.top) * scaleY);
        
        setCoords({ x, y, px: e.clientX - rect.left, py: e.clientY - rect.top });
    };

    return (
        <Dialog open={true} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 800 }}>ADB Calibration Required</DialogTitle>
            <DialogContent>
                <Typography sx={{ mb: 2, color: 'text.secondary', fontSize: 14 }}>
                    We need to know exactly where the <b>Send button</b> is. Click it on the image below to place a marker, then click <b>Test & Resume</b> to proceed.
                </Typography>
                <Box sx={{ textAlign: 'center', bgcolor: '#000', borderRadius: 1, overflow: 'hidden', p: 1 }}>
                    <Box sx={{ position: 'relative', display: 'inline-block' }}>
                        <img 
                            src={`data:image/png;base64,${image}`} 
                            alt="Phone Screen" 
                            style={{ maxWidth: '100%', maxHeight: '60vh', cursor: 'crosshair', borderRadius: '4px', display: 'block' }} 
                            onClick={handleImageClick} 
                        />
                        {coords && (
                            <Box sx={{
                                position: 'absolute',
                                left: coords.px,
                                top: coords.py,
                                width: 24,
                                height: 24,
                                border: '2px solid #25d366',
                                borderRadius: '50%',
                                transform: 'translate(-50%, -50%)',
                                pointerEvents: 'none',
                                boxShadow: '0 0 0 1px white, inset 0 0 0 1px white',
                                backgroundColor: 'rgba(37, 211, 102, 0.3)'
                            }} />
                        )}
                    </Box>
                </Box>
            </DialogContent>
            <DialogActions sx={{ p: 2, bgcolor: '#f9f8f6' }}>
                <Button 
                    variant="contained" 
                    disabled={!coords} 
                    onClick={() => onCoordinateSelected({x: coords.x, y: coords.y})} 
                    sx={{ bgcolor: '#2563c4', textTransform: 'none', fontWeight: 600 }}
                >
                    Test & Resume Automation
                </Button>
            </DialogActions>
        </Dialog>
    );
};
export default window.CalibrationModal;
