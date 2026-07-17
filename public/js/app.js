/**
 * CompareX - Main Application
 * Smart Text & File Comparison Tool
 * Version 1.0.0
 */

import { DiffEngine } from './diff-engine.js';
import { FileParser } from './file-parser.js';
import { UIController } from './ui-controller.js';

class CompareX {
    constructor() {
        this.diffEngine = new DiffEngine();
        this.fileParser = new FileParser();
        this.ui = new UIController(this);
        
        this.state = {
            leftContent: '',
            rightContent: '',
            diffResult: null,
            isComparing: false,
            theme: 'dark',
            showMinimap: true,
            syncScroll: true,
            history: {
                left: [],
                right: [],
                index: -1
            }
        };
        
        this.init();
    }

    init() {
        this.ui.initialize();
        this.setupEventListeners();
        this.loadSampleData();
        this.setupKeyboardShortcuts();
        
        console.log('🚀 CompareX initialized successfully');
        this.ui.showToast('Welcome to CompareX!', 'success');
    }

    setupEventListeners() {
        // Compare
        document.getElementById('compareBtn').addEventListener('click', () => this.compare());
        document.getElementById('compareBtn2').addEventListener('click', () => this.compare());

        // Swap
        document.getElementById('swapBtn').addEventListener('click', () => this.swapInputs());

        // Clear
        document.getElementById('clearBtn').addEventListener('click', () => this.clearAll());

        // Theme
        document.getElementById('themeToggle').addEventListener('click', () => this.toggleTheme());

        // Minimap
        document.getElementById('minimapToggle').addEventListener('click', () => this.toggleMinimap());

        // File upload buttons
        document.querySelectorAll('[data-action="upload"]').forEach(btn => {
            btn.addEventListener('click', () => this.handleUpload(btn.dataset.side));
        });

        // Paste buttons
        document.querySelectorAll('[data-action="paste"]').forEach(btn => {
            btn.addEventListener('click', () => this.handlePaste(btn.dataset.side));
        });

        // Clear side buttons
        document.querySelectorAll('.input-side [data-action="clear"]').forEach(btn => {
            btn.addEventListener('click', () => this.clearSide(btn.closest('.input-side')));
        });

        // Input changes
        document.getElementById('leftEditor').addEventListener('input', () => {
            this.updateInputStats('left');
            this.saveHistory('left');
        });
        document.getElementById('rightEditor').addEventListener('input', () => {
            this.updateInputStats('right');
            this.saveHistory('right');
        });

        // Drag and drop
        this.setupDragDrop('left');
        this.setupDragDrop('right');

        // Window resize
        window.addEventListener('resize', () => {
            if (this.state.diffResult) {
                this.ui.renderDiff(this.state.diffResult);
            }
        });
    }

    setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Ctrl+Enter to compare
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                this.compare();
            }
            
            // Ctrl+Z undo
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                this.undo();
            }
            
            // Ctrl+Shift+Z or Ctrl+Y redo
            if ((e.ctrlKey || e.metaKey) && (e.key === 'Z' || (e.key === 'y'))) {
                e.preventDefault();
                this.redo();
            }
            
            // Ctrl+S to save/export
            if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                this.exportComparison();
            }
        });
    }

    loadSampleData() {
        const sampleLeft = `The quick brown fox jumps over the lazy dog.
This is a sample text for comparison.
Line 3 remains unchanged.
Line 4 will be modified.
Line 5 is only on the left.`;

        const sampleRight = `The quick brown fox leaps over the lazy dog.
This is a sample text for comparison.
Line 3 remains unchanged.
Line 4 has been modified here.
Line 6 is only on the right.`;

        document.getElementById('leftEditor').value = sampleLeft;
        document.getElementById('rightEditor').value = sampleRight;
        
        this.updateInputStats('left');
        this.updateInputStats('right');
        
        // Auto-compare after a short delay
        setTimeout(() => this.compare(), 300);
    }

    async compare() {
        if (this.state.isComparing) return;
        
        const leftText = document.getElementById('leftEditor').value;
        const rightText = document.getElementById('rightEditor').value;
        
        if (!leftText.trim() && !rightText.trim()) {
            this.ui.showToast('Please enter text or upload files to compare.', 'info');
            return;
        }
        
        if (!leftText.trim()) {
            this.ui.showToast('Left input is empty.', 'error');
            return;
        }
        
        if (!rightText.trim()) {
            this.ui.showToast('Right input is empty.', 'error');
            return;
        }

        this.state.isComparing = true;
        this.ui.setLoading(true);

        try {
            const result = await this.diffEngine.compare(leftText, rightText);
            this.state.diffResult = result;
            this.ui.renderDiff(result);
            this.ui.updateStats(result.stats);
            this.ui.showToast('Comparison complete!', 'success');
        } catch (error) {
            this.ui.showToast(`Comparison failed: ${error.message}`, 'error');
            console.error('Comparison error:', error);
        } finally {
            this.state.isComparing = false;
            this.ui.setLoading(false);
        }
    }

    async handleUpload(side) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = [
            '.txt', '.pdf', '.docx', '.xlsx', '.xls', '.csv',
            '.json', '.xml', '.html', '.css', '.js', '.ts',
            '.java', '.py', '.c', '.cpp', '.go', '.php',
            '.sql', '.md', '.log'
        ].join(',');
        
        input.onchange = async () => {
            if (input.files.length === 0) return;
            
            const file = input.files[0];
            try {
                const content = await this.fileParser.parseFile(file);
                const editor = side === 'left' ? 
                    document.getElementById('leftEditor') : 
                    document.getElementById('rightEditor');
                editor.value = content;
                this.updateInputStats(side);
                this.ui.showToast(`Loaded ${file.name} (${content.length} chars)`, 'success');
                
                // Auto-compare
                setTimeout(() => this.compare(), 200);
            } catch (error) {
                this.ui.showToast(`Failed to load file: ${error.message}`, 'error');
                console.error('File upload error:', error);
            }
        };
        
        input.click();
    }

    async handlePaste(side) {
        try {
            const text = await navigator.clipboard.readText();
            const editor = side === 'left' ? 
                document.getElementById('leftEditor') : 
                document.getElementById('rightEditor');
            editor.value = text;
            this.updateInputStats(side);
            this.ui.showToast('Pasted from clipboard', 'success');
            
            // Auto-compare
            setTimeout(() => this.compare(), 200);
        } catch (error) {
            this.ui.showToast('Failed to read clipboard', 'error');
            console.error('Paste error:', error);
        }
    }

    swapInputs() {
        const leftEditor = document.getElementById('leftEditor');
        const rightEditor = document.getElementById('rightEditor');
        const temp = leftEditor.value;
        leftEditor.value = rightEditor.value;
        rightEditor.value = temp;
        
        this.updateInputStats('left');
        this.updateInputStats('right');
        this.ui.showToast('Swapped inputs', 'info');
        
        // Re-compare
        setTimeout(() => this.compare(), 200);
    }

    clearAll() {
        document.getElementById('leftEditor').value = '';
        document.getElementById('rightEditor').value = '';
        this.updateInputStats('left');
        this.updateInputStats('right');
        this.state.diffResult = null;
        this.ui.renderDiff(null);
        this.ui.updateStats(null);
        this.ui.showToast('Cleared all content', 'info');
    }

    clearSide(sideElement) {
        const editor = sideElement.querySelector('.input-editor');
        if (editor) {
            editor.value = '';
            const side = editor.id === 'leftEditor' ? 'left' : 'right';
            this.updateInputStats(side);
            
            // Re-compare if both sides have content
            const leftText = document.getElementById('leftEditor').value;
            const rightText = document.getElementById('rightEditor').value;
            if (leftText.trim() && rightText.trim()) {
                setTimeout(() => this.compare(), 200);
            } else {
                this.state.diffResult = null;
                this.ui.renderDiff(null);
                this.ui.updateStats(null);
            }
        }
    }

    updateInputStats(side) {
        const editor = side === 'left' ? 
            document.getElementById('leftEditor') : 
            document.getElementById('rightEditor');
        const text = editor.value;
        
        const chars = text.length;
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const lines = text.split('\n').length;
        
        const charsEl = document.getElementById(`${side}Chars`);
        const wordsEl = document.getElementById(`${side}Words`);
        const linesEl = document.getElementById(`${side}Lines`);
        
        if (charsEl) charsEl.textContent = `${chars} chars`;
        if (wordsEl) wordsEl.textContent = `${words} words`;
        if (linesEl) linesEl.textContent = `${lines} lines`;
    }

    toggleTheme() {
        const body = document.body;
        body.classList.toggle('light-mode');
        this.state.theme = body.classList.contains('light-mode') ? 'light' : 'dark';
        this.ui.showToast(`Theme: ${this.state.theme} mode`, 'info');
    }

    toggleMinimap() {
        this.state.showMinimap = !this.state.showMinimap;
        document.querySelectorAll('.minimap').forEach(el => {
            el.style.display = this.state.showMinimap ? '' : 'none';
        });
        this.ui.showToast(
            this.state.showMinimap ? 'Minimap shown' : 'Minimap hidden', 
            'info'
        );
    }

    setupDragDrop(side) {
        const dropZone = document.getElementById(`${side}Drop`);
        const editor = document.getElementById(`${side}Editor`);
        
        if (!dropZone || !editor) return;
        
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('active');
        });
        
        dropZone.addEventListener('dragleave', () => {
            dropZone.classList.remove('active');
        });
        
        dropZone.addEventListener('drop', async (e) => {
            e.preventDefault();
            dropZone.classList.remove('active');
            
            const files = e.dataTransfer.files;
            if (files.length === 0) return;
            
            const file = files[0];
            try {
                const content = await this.fileParser.parseFile(file);
                editor.value = content;
                this.updateInputStats(side);
                this.ui.showToast(`Loaded ${file.name}`, 'success');
                setTimeout(() => this.compare(), 200);
            } catch (error) {
                this.ui.showToast(`Failed to load file: ${error.message}`, 'error');
                console.error('Drag & drop error:', error);
            }
        });
    }

    saveHistory(side) {
        const editor = document.getElementById(`${side}Editor`);
        if (!editor) return;
        
        const content = editor.value;
        const history = this.state.history[side];
        
        // Don't save if same as last
        if (history.length > 0 && history[history.length - 1] === content) {
            return;
        }
        
        // Remove future history if we're not at the end
        if (this.state.history.index < history.length - 1) {
            history.length = this.state.history.index + 1;
        }
        
        history.push(content);
        this.state.history.index = history.length - 1;
        
        // Limit history size
        if (history.length > 50) {
            history.shift();
            this.state.history.index--;
        }
    }

    undo() {
        const activeEditor = document.activeElement;
        if (!activeEditor || !activeEditor.classList.contains('input-editor')) return;
        
        const side = activeEditor.id === 'leftEditor' ? 'left' : 'right';
        const history = this.state.history[side];
        
        if (this.state.history.index > 0) {
            this.state.history.index--;
            const content = history[this.state.history.index];
            activeEditor.value = content;
            this.updateInputStats(side);
            this.ui.showToast('Undo', 'info');
            
            // Re-compare
            setTimeout(() => this.compare(), 200);
        }
    }

    redo() {
        const activeEditor = document.activeElement;
        if (!activeEditor || !activeEditor.classList.contains('input-editor')) return;
        
        const side = activeEditor.id === 'leftEditor' ? 'left' : 'right';
        const history = this.state.history[side];
        
        if (this.state.history.index < history.length - 1) {
            this.state.history.index++;
            const content = history[this.state.history.index];
            activeEditor.value = content;
            this.updateInputStats(side);
            this.ui.showToast('Redo', 'info');
            
            // Re-compare
            setTimeout(() => this.compare(), 200);
        }
    }

    async exportComparison() {
        if (!this.state.diffResult) {
            this.ui.showToast('No comparison to export', 'info');
            return;
        }
        
        try {
            const response = await fetch('/api/export', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    format: 'html',
                    content: this.state.diffResult,
                    type: 'diff'
                })
            });
            
            if (!response.ok) throw new Error('Export failed');
            
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `comparison-${Date.now()}.html`;
            a.click();
            URL.revokeObjectURL(url);
            
            this.ui.showToast('Export successful!', 'success');
        } catch (error) {
            this.ui.showToast(`Export failed: ${error.message}`, 'error');
            console.error('Export error:', error);
        }
    }
}

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.compareX = new CompareX();
});
