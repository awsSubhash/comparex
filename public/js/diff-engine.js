/**
 * CompareX - Diff Engine
 * Implements Myers diff algorithm with optimizations
 */

export class DiffEngine {
    constructor() {
        this.maxLineCount = 100000; // Maximum lines to compare
    }

    async compare(text1, text2) {
        return new Promise((resolve, reject) => {
            try {
                const startTime = performance.now();
                
                // Normalize inputs
                const normalized1 = this.normalizeText(text1);
                const normalized2 = this.normalizeText(text2);
                
                // Split into lines
                const lines1 = normalized1.split('\n');
                const lines2 = normalized2.split('\n');
                
                // Check size limits
                if (lines1.length > this.maxLineCount || lines2.length > this.maxLineCount) {
                    throw new Error(`File too large. Maximum ${this.maxLineCount} lines allowed.`);
                }
                
                // Compute diff
                const changes = this.computeDiff(lines1, lines2);
                
                // Calculate statistics
                const stats = this.calculateStats(lines1, lines2, changes);
                
                // Detect moved blocks
                this.detectMovedBlocks(changes);
                
                // Post-process for better readability
                this.postProcessDiff(changes);
                
                resolve({
                    changes,
                    stats,
                    time: Math.round(performance.now() - startTime),
                    lines1: lines1.length,
                    lines2: lines2.length
                });
            } catch (error) {
                reject(error);
            }
        });
    }

    normalizeText(text) {
        // Normalize line endings and whitespace
        return text
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/\t/g, '    ')
            .replace(/[ \t]+$/gm, '')
            .replace(/\n{3,}/g, '\n\n');
    }

    computeDiff(lines1, lines2) {
        const n = lines1.length;
        const m = lines2.length;
        
        // Use Myers diff algorithm
        // Build edit graph
        const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
        
        // Fill matrix
        for (let i = 1; i <= n; i++) {
            for (let j = 1; j <= m; j++) {
                if (lines1[i - 1] === lines2[j - 1]) {
                    dp[i][j] = dp[i - 1][j - 1] + 1;
                } else {
                    dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
                }
            }
        }
        
        // Backtrack to find diff
        const changes = [];
        let i = n, j = m;
        
        while (i > 0 || j > 0) {
            if (i > 0 && j > 0 && lines1[i - 1] === lines2[j - 1]) {
                changes.push({
                    type: 'equal',
                    line: lines1[i - 1],
                    oldIdx: i - 1,
                    newIdx: j - 1,
                    content: lines1[i - 1]
                });
                i--;
                j--;
            } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
                changes.push({
                    type: 'added',
                    line: lines2[j - 1],
                    oldIdx: null,
                    newIdx: j - 1,
                    content: lines2[j - 1]
                });
                j--;
            } else if (i > 0 && (j === 0 || dp[i - 1][j] > dp[i][j - 1])) {
                changes.push({
                    type: 'removed',
                    line: lines1[i - 1],
                    oldIdx: i - 1,
                    newIdx: null,
                    content: lines1[i - 1]
                });
                i--;
            }
        }
        
        changes.reverse();
        return changes;
    }

    calculateStats(lines1, lines2, changes) {
        let added = 0, removed = 0, modified = 0, equal = 0;
        let totalChanges = 0;
        
        for (const change of changes) {
            switch (change.type) {
                case 'added':
                    added++;
                    totalChanges++;
                    break;
                case 'removed':
                    removed++;
                    totalChanges++;
                    break;
                case 'modified':
                    modified++;
                    totalChanges++;
                    break;
                case 'equal':
                    equal++;
                    break;
            }
        }
        
        const total = Math.max(lines1.length, lines2.length);
        const similarity = total > 0 ? Math.round((equal / total) * 100) : 100;
        
        return {
            added,
            removed,
            modified,
            equal,
            similarity,
            totalChanges,
            lines1: lines1.length,
            lines2: lines2.length
        };
    }

    detectMovedBlocks(changes) {
        // Simplified moved block detection
        // Look for identical lines that appear as both removed and added
        const removedLines = changes
            .filter(c => c.type === 'removed')
            .map(c => c.content);
        
        const addedLines = changes
            .filter(c => c.type === 'added')
            .map(c => c.content);
        
        // Find lines that appear in both removed and added
        const movedSet = new Set();
        const addedSet = new Set(addedLines);
        
        for (const line of removedLines) {
            if (addedSet.has(line) && !movedSet.has(line)) {
                movedSet.add(line);
            }
        }
        
        // Mark moved blocks
        for (let i = 0; i < changes.length; i++) {
            const c = changes[i];
            if (movedSet.has(c.content)) {
                if (c.type === 'removed' || c.type === 'added') {
                    c.type = 'moved';
                }
            }
        }
        
        // Recalculate stats
        let moved = 0;
        for (const c of changes) {
            if (c.type === 'moved') moved++;
        }
    }

    postProcessDiff(changes) {
        // Merge adjacent similar changes for better readability
        const processed = [];
        let i = 0;
        
        while (i < changes.length) {
            const current = changes[i];
            
            // Check if we have a removed-added pair that could be a modification
            if (i + 1 < changes.length &&
                current.type === 'removed' &&
                changes[i + 1].type === 'added') {
                
                // If the lines are similar (not identical), mark as modified
                const next = changes[i + 1];
                if (this.areLinesSimilar(current.content, next.content)) {
                    processed.push({
                        type: 'modified',
                        oldLine: current.content,
                        newLine: next.content,
                        oldIdx: current.oldIdx,
                        newIdx: next.newIdx,
                        content: current.content + ' → ' + next.content
                    });
                    i += 2;
                    continue;
                }
            }
            
            processed.push(current);
            i++;
        }
        
        // Replace changes array
        changes.length = 0;
        changes.push(...processed);
    }

    areLinesSimilar(line1, line2) {
        if (line1 === line2) return false;
        
        // Simple similarity check: if they share more than 50% of words
        const words1 = line1.split(/\s+/).filter(w => w.length > 0);
        const words2 = line2.split(/\s+/).filter(w => w.length > 0);
        
        if (words1.length === 0 || words2.length === 0) return false;
        
        const common = words1.filter(w => words2.includes(w));
        const similarity = common.length / Math.max(words1.length, words2.length);
        
        return similarity > 0.5;
    }

    // Utility method for inline character diff
    computeCharDiff(str1, str2) {
        // Simple character-level diff for inline highlighting
        const result = [];
        const maxLen = Math.max(str1.length, str2.length);
        
        for (let i = 0; i < maxLen; i++) {
            const char1 = i < str1.length ? str1[i] : null;
            const char2 = i < str2.length ? str2[i] : null;
            
            if (char1 === char2) {
                result.push({ type: 'equal', char: char1 });
            } else if (char1 === null) {
                result.push({ type: 'added', char: char2 });
            } else if (char2 === null) {
                result.push({ type: 'removed', char: char1 });
            } else {
                result.push({ type: 'modified', old: char1, new: char2 });
            }
        }
        
        return result;
    }
}
