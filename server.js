const express = require('express');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const csv = require('csv-parse');
const xml2js = require('xml2js');
const { JSDOM } = require('jsdom');
const cheerio = require('cheerio');
const hljs = require('highlight.js');
const escapeHtml = require('escape-html');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 100 * 1024 * 1024 // 100MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'text/plain',
            'application/pdf',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-excel',
            'text/csv',
            'application/json',
            'application/xml',
            'text/xml',
            'text/html',
            'text/css',
            'application/javascript',
            'text/javascript',
            'text/markdown',
            'text/x-log'
        ];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Unsupported file type'), false);
        }
    }
});

// File parsing utilities
class FileParser {
    static async parseFile(filePath, mimetype) {
        const buffer = fs.readFileSync(filePath);
        const ext = path.extname(filePath).toLowerCase();

        try {
            switch (ext) {
                case '.txt':
                case '.log':
                case '.md':
                    return buffer.toString('utf-8');

                case '.pdf':
                    return await this.parsePDF(buffer);

                case '.docx':
                    return await this.parseDOCX(buffer);

                case '.xlsx':
                case '.xls':
                    return await this.parseExcel(buffer);

                case '.csv':
                    return await this.parseCSV(buffer);

                case '.json':
                    return await this.parseJSON(buffer);

                case '.xml':
                    return await this.parseXML(buffer);

                case '.html':
                    return await this.parseHTML(buffer);

                case '.css':
                case '.js':
                case '.ts':
                case '.java':
                case '.py':
                case '.c':
                case '.cpp':
                case '.go':
                case '.php':
                case '.sql':
                    return this.parseCode(buffer.toString('utf-8'), ext);

                default:
                    return buffer.toString('utf-8');
            }
        } catch (error) {
            throw new Error(`Failed to parse file: ${error.message}`);
        }
    }

    static async parsePDF(buffer) {
        try {
            const data = await pdfParse(buffer);
            return data.text;
        } catch (error) {
            if (error.message.includes('password')) {
                throw new Error('Password-protected PDF. Please provide a password.');
            }
            throw error;
        }
    }

    static async parseDOCX(buffer) {
        try {
            const result = await mammoth.extractRawText({ buffer });
            return result.value;
        } catch (error) {
            throw new Error(`Invalid DOCX file: ${error.message}`);
        }
    }

    static async parseExcel(buffer) {
        try {
            const workbook = XLSX.read(buffer, { type: 'buffer' });
            let text = '';
            workbook.SheetNames.forEach(sheetName => {
                const worksheet = workbook.Sheets[sheetName];
                const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
                text += `\n--- Sheet: ${sheetName} ---\n`;
                data.forEach(row => {
                    text += row.join('\t') + '\n';
                });
            });
            return text;
        } catch (error) {
            throw new Error(`Corrupted Excel file: ${error.message}`);
        }
    }

    static async parseCSV(buffer) {
        return new Promise((resolve, reject) => {
            const text = buffer.toString('utf-8');
            csv.parse(text, {
                columns: true,
                skip_empty_lines: true,
                trim: true
            }, (err, records) => {
                if (err) {
                    reject(new Error(`Invalid CSV: ${err.message}`));
                    return;
                }
                let result = '';
                if (records.length > 0) {
                    result += Object.keys(records[0]).join('\t') + '\n';
                    records.forEach(record => {
                        result += Object.values(record).join('\t') + '\n';
                    });
                }
                resolve(result);
            });
        });
    }

    static async parseJSON(buffer) {
        try {
            const data = JSON.parse(buffer.toString('utf-8'));
            return JSON.stringify(data, null, 2);
        } catch (error) {
            throw new Error(`Invalid JSON: ${error.message}`);
        }
    }

    static async parseXML(buffer) {
        try {
            const parser = new xml2js.Parser({ explicitArray: false });
            const result = await parser.parseStringPromise(buffer.toString('utf-8'));
            return JSON.stringify(result, null, 2);
        } catch (error) {
            throw new Error(`Invalid XML: ${error.message}`);
        }
    }

    static async parseHTML(buffer) {
        try {
            const html = buffer.toString('utf-8');
            const $ = cheerio.load(html);
            // Remove script and style tags
            $('script, style').remove();
            // Get text content
            const text = $('body').text();
            return text.replace(/\s+/g, ' ').trim();
        } catch (error) {
            throw new Error(`Invalid HTML: ${error.message}`);
        }
    }

    static parseCode(content, ext) {
        // For code files, return as-is but with syntax highlighting metadata
        const languageMap = {
            '.js': 'javascript',
            '.ts': 'typescript',
            '.java': 'java',
            '.py': 'python',
            '.c': 'c',
            '.cpp': 'cpp',
            '.go': 'go',
            '.php': 'php',
            '.sql': 'sql',
            '.css': 'css',
            '.html': 'html'
        };
        const language = languageMap[ext] || 'plaintext';
        
        // Add language marker for UI
        return `<!-- language: ${language} -->\n${content}`;
    }
}

// Comparison Engine
class ComparisonEngine {
    static compare(text1, text2) {
        const startTime = performance.now();
        
        // Normalize inputs
        const normalized1 = this.normalizeText(text1);
        const normalized2 = this.normalizeText(text2);
        
        // Split into lines
        const lines1 = normalized1.split('\n');
        const lines2 = normalized2.split('\n');
        
        // Compute diff using Myers algorithm (simplified)
        const diff = this.computeDiff(lines1, lines2);
        
        // Calculate statistics
        const stats = this.calculateStats(lines1, lines2, diff);
        
        return {
            diff,
            stats,
            time: Math.round(performance.now() - startTime),
            lines1: lines1.length,
            lines2: lines2.length
        };
    }

    static normalizeText(text) {
        // Remove excessive whitespace but keep line breaks
        return text
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/\t/g, '    ')
            .replace(/[ \t]+$/gm, '')
            .replace(/\n{3,}/g, '\n\n');
    }

    static computeDiff(lines1, lines2) {
        const n = lines1.length;
        const m = lines2.length;
        
        // Create edit matrix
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

    static calculateStats(lines1, lines2, diff) {
        let added = 0, removed = 0, modified = 0, equal = 0;
        
        for (const change of diff) {
            switch (change.type) {
                case 'added': added++; break;
                case 'removed': removed++; break;
                case 'modified': modified++; break;
                case 'equal': equal++; break;
            }
        }
        
        // Detect modifications (lines that exist in both but differ)
        const total = lines1.length + lines2.length;
        const similarity = total > 0 ? Math.round((equal / Math.max(lines1.length, lines2.length)) * 100) : 100;
        
        return {
            added,
            removed,
            modified,
            equal,
            similarity,
            totalChanges: added + removed + modified,
            lines1: lines1.length,
            lines2: lines2.length
        };
    }
}

// API Routes
app.post('/api/compare', async (req, res) => {
    try {
        const { text1, text2 } = req.body;
        
        if (!text1 && !text2) {
            return res.status(400).json({ error: 'Both texts are required' });
        }
        
        const result = ComparisonEngine.compare(text1 || '', text2 || '');
        res.json(result);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }
        
        const { mimetype } = req.file;
        const content = await FileParser.parseFile(req.file.path, mimetype);
        
        // Clean up uploaded file
        fs.unlinkSync(req.file.path);
        
        res.json({
            content,
            filename: req.file.originalname,
            size: req.file.size,
            type: mimetype
        });
    } catch (error) {
        // Clean up on error
        if (req.file && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/export', (req, res) => {
    try {
        const { format, content, type } = req.body;
        
        let filename = `comparison-${Date.now()}`;
        let mimeType = 'text/plain';
        let data = content;
        
        switch (format) {
            case 'html':
                filename += '.html';
                mimeType = 'text/html';
                data = this.generateHTMLReport(content);
                break;
            case 'json':
                filename += '.json';
                mimeType = 'application/json';
                data = JSON.stringify(content, null, 2);
                break;
            case 'csv':
                filename += '.csv';
                mimeType = 'text/csv';
                data = this.generateCSV(content);
                break;
            default:
                filename += '.txt';
                mimeType = 'text/plain';
        }
        
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(data);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper methods for export
ComparisonEngine.generateHTMLReport = function(diffData) {
    const { diff, stats } = diffData;
    let html = `<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>CompareX - Comparison Report</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; background: #f6f8fa; }
        .header { background: white; padding: 20px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); margin-bottom: 20px; }
        .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px; margin: 20px 0; }
        .stat-card { background: white; padding: 15px; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .stat-card .value { font-size: 24px; font-weight: bold; }
        .stat-card .label { color: #57606a; font-size: 14px; }
        .diff-view { background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
        .diff-line { display: flex; padding: 2px 10px; font-family: 'Courier New', monospace; font-size: 14px; line-height: 1.6; }
        .diff-line .num { color: #8b949e; min-width: 40px; text-align: right; padding-right: 15px; user-select: none; }
        .diff-line.added { background: #d4fcd4; border-left: 3px solid #2ea043; }
        .diff-line.removed { background: #ffd4d4; border-left: 3px solid #cf222e; }
        .diff-line.modified { background: #fcf4d4; border-left: 3px solid #d4a72c; }
        .diff-line.equal { background: white; }
        .diff-line .text { flex: 1; white-space: pre-wrap; word-break: break-all; }
        .footer { margin-top: 20px; text-align: center; color: #57606a; font-size: 14px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>CompareX - Comparison Report</h1>
        <div class="stats">`;
    
    const statItems = [
        { label: 'Similarity', value: stats.similarity + '%' },
        { label: 'Added', value: stats.added },
        { label: 'Removed', value: stats.removed },
        { label: 'Modified', value: stats.modified },
        { label: 'Total Changes', value: stats.totalChanges }
    ];
    
    statItems.forEach(item => {
        html += `
            <div class="stat-card">
                <div class="value">${item.value}</div>
                <div class="label">${item.label}</div>
            </div>`;
    });
    
    html += `
        </div>
    </div>
    <div class="diff-view">`;
    
    diff.forEach(change => {
        const type = change.type;
        const num = change.oldIdx !== null ? change.oldIdx + 1 : ' ';
        html += `
            <div class="diff-line ${type}">
                <span class="num">${num}</span>
                <span class="text">${escapeHtml(change.content)}</span>
            </div>`;
    });
    
    html += `
    </div>
    <div class="footer">
        Generated by CompareX on ${new Date().toLocaleString()}
    </div>
</body>
</html>`;
    
    return html;
};

ComparisonEngine.generateCSV = function(diffData) {
    let csv = 'Type,Line,Content\n';
    diffData.diff.forEach(change => {
        const line = change.oldIdx !== null ? change.oldIdx + 1 : '';
        csv += `${change.type},${line},"${change.content.replace(/"/g, '""')}"\n`;
    });
    return csv;
};

// Serve index.html for all other routes
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: err.message || 'Internal server error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 CompareX running on http://localhost:${PORT}`);
    console.log(`📊 Ready to compare files up to 100MB`);
});
