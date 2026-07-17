/**
 * CompareX - UI Controller
 * Manages all UI interactions and rendering
 */

export class UIController {
    constructor(app) {
        this.app = app;
        this.toastContainer = document.getElementById('toastContainer');
        this.statusBar = document.getElementById('statusBar');
        this.leftResultContent = document.getElementById('leftResultContent');
        this.rightResultContent = document.getElementById('rightResultContent');
        this.leftMinimap = document.getElementById('leftMinimap');
        this.rightMinimap = document.getElementById('rightMinimap');
        this.statsElements = {
            added: document.getElementById('statAdded'),
            removed: document.getElementById('statRemoved'),
            modified: document.getElementById('statModified'),
            moved: document.getElementById('statMoved'),
            similarity: document.getElementById('statSimilarity'),
            time: document.getElementById('statTime')
        };
        this.syncScroll = true;
    }

    initialize() {
        // Set up sync scroll
        this.setupSyncScroll();
        
        // Set up minimap click events
        this.setupMinimapClick();
        
        // Set initial state
        this.updateStats(null);
        this.setLoading(false);
    }

    setupSyncScroll() {
        const leftContent = this.leftResultContent;
        const rightContent = this.rightResultContent;
        let scrolling = false;

        const sync = (from, to) => {
            if (!this.syncScroll || scrolling) return;
            scrolling = true;
            to.scrollTop = from.scrollTop;
            requestAnimationFrame(() => { scrolling = false; });
        };

        leftContent.addEventListener('scroll', () => sync(leftContent, rightContent));
        rightContent.addEventListener('scroll', () => sync(rightContent, leftContent));
    }

    setupMinimapClick() {
        const handleMinimapClick = (content, minimap) => (e) => {
            const rect = minimap.getBoundingClientRect();
            const y = (e.clientY - rect.top) / rect.height;
            const scrollHeight = content.scrollHeight;
            const clientHeight = content.clientHeight;
            content.scrollTop = (y * scrollHeight) - (clientHeight / 2);
        };

        this.leftMinimap.addEventListener('click', 
            handleMinimapClick(this.leftResultContent, this.leftMinimap));
        this.rightMinimap.addEventListener('click', 
            handleMinimapClick(this.rightResultContent, this.rightMinimap));
    }

    renderDiff(result) {
        if (!result) {
            this.showEmptyState();
            return;
        }

        const { changes } = result;
        const leftLines = [];
        const rightLines = [];
        let leftNum = 1, rightNum = 1;

        for (const change of changes) {
            switch (change.type) {
                case 'equal':
                    leftLines.push({ num: leftNum++, text: change.content, type: 'equal' });
                    rightLines.push({ num: rightNum++, text: change.content, type: 'equal' });
                    break;
                case 'removed':
                    leftLines.push({ num: leftNum++, text: change.content, type: 'removed' });
                    rightLines.push({ num: null, text: '', type: 'empty' });
                    break;
                case 'added':
                    leftLines.push({ num: null, text: '', type: 'empty' });
                    rightLines.push({ num: rightNum++, text: change.content, type: 'added' });
                    break;
                case 'modified':
                    leftLines.push({ num: leftNum++, text: change.oldLine || change.content, type: 'modified' });
                    rightLines.push({ num: rightNum++, text: change.newLine || change.content, type: 'modified' });
                    break;
                case 'moved':
                    leftLines.push({ num: leftNum++, text: change.content, type: 'moved' });
                    rightLines.push({ num: rightNum++, text: change.content, type: 'moved' });
                    break;
            }
        }

        // Render left
        this.leftResultContent.innerHTML = this.renderLines(leftLines);
        // Render right
        this.rightResultContent.innerHTML = this.renderLines(rightLines);

        // Update minimap
        this.updateMinimap(leftLines, rightLines);

        // Update line counts
        document.getElementById('leftResultStats').textContent = leftLines.length + ' lines';
        document.getElementById('rightResultStats').textContent = rightLines.length + ' lines';
    }

    renderLines(lines) {
        let html = '<pre>';
        for (const line of lines) {
            const typeClass = line.type !== 'equal' && line.type !== 'empty' ? line.type : '';
            const num = line.num !== null ? line.num : ' ';
            const text = this.escapeHtml(line.text || '');
            html += `<div class="line ${typeClass}">
                <span class="num">${num}</span>
                <span class="text">${text || '—'}</span>
            </div>`;
        }
        html += '</pre>';
        return html;
    }

    updateMinimap(leftLines, rightLines) {
        const total = Math.max(leftLines.length, rightLines.length, 1);
        
        [this.leftMinimap, this.rightMinimap].forEach((map, idx) => {
            const lines = idx === 0 ? leftLines : rightLines;
            map.innerHTML = '';
            
            const height = map.clientHeight || 100;
            const barHeight = Math.max(2, height / total);
            
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                if (line.type !== 'equal' && line.type !== 'empty') {
                    const bar = document.createElement('div');
                    bar.className = `bar ${line.type}`;
                    const top = (i / total) * height;
                    bar.style.top = top + 'px';
                    bar.style.height = barHeight + 'px';
                    map.appendChild(bar);
                }
            }
        });
    }

    updateStats(stats) {
        if (!stats) {
            Object.values(this.statsElements).forEach(el => {
                if (el) el.textContent = '0';
            });
            if (this.statsElements.similarity) {
                this.statsElements.similarity.textContent = '100%';
            }
            return;
        }

        const mapping = {
            added: stats.added || 0,
            removed: stats.removed || 0,
            modified: stats.modified || 0,
            moved: stats.moved || 0,
            similarity: (stats.similarity || 100) + '%',
            time: (stats.time || 0) + 'ms'
        };

        Object.keys(mapping).forEach(key => {
            if (this.statsElements[key]) {
                this.statsElements[key].textContent = mapping[key];
            }
        });

        // Update status bar
        this.statusBar.textContent = `Compared · ${stats.similarity || 100}% similar · ${stats.totalChanges || 0} changes`;
    }

    showEmptyState() {
        const emptyContent = '<pre><div class="line"><span class="num">1</span><span class="text">— No comparison results —</span></div></pre>';
        this.leftResultContent.innerHTML = emptyContent;
        this.rightResultContent.innerHTML = emptyContent;
        this.leftMinimap.innerHTML = '';
        this.rightMinimap.innerHTML = '';
        this.statusBar.textContent = 'Ready';
    }

    setLoading(isLoading) {
        if (isLoading) {
            document.querySelector('.main').classList.add('loading');
            this.statusBar.textContent = 'Comparing...';
        } else {
            document.querySelector('.main').classList.remove('loading');
        }
    }

    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        
        this.toastContainer.appendChild(toast);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Utility: scroll to specific line
    scrollToLine(contentElement, lineNumber) {
        const lines = contentElement.querySelectorAll('.line');
        if (lineNumber >= 1 && lineNumber <= lines.length) {
            const targetLine = lines[lineNumber - 1];
            if (targetLine) {
                targetLine.scrollIntoView({ block: 'center' });
                // Highlight briefly
                targetLine.style.transition = 'background 0.3s';
                targetLine.style.background = 'var(--accent-bg)';
                setTimeout(() => {
                    targetLine.style.background = '';
                }, 1500);
            }
        }
    }

    // Utility: filter lines by type
    filterLines(type) {
        const leftLines = this.leftResultContent.querySelectorAll('.line');
        const rightLines = this.rightResultContent.querySelectorAll('.line');
        
        const filter = (lines, showType) => {
            lines.forEach(line => {
                const hasType = line.classList.contains(showType);
                line.style.display = hasType || showType === 'all' ? '' : 'none';
            });
        };
        
        filter(leftLines, type);
        filter(rightLines, type);
    }

    // Utility: toggle line numbers
    toggleLineNumbers(show) {
        const numbers = document.querySelectorAll('.result-content .num');
        numbers.forEach(num => {
            num.style.display = show ? '' : 'none';
        });
    }
}
