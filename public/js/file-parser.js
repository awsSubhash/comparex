/**
 * CompareX - File Parser
 * Handles parsing of various file formats
 */

export class FileParser {
    constructor() {
        this.supportedTypes = [
            'txt', 'pdf', 'docx', 'xlsx', 'xls', 'csv',
            'json', 'xml', 'html', 'css', 'js', 'ts',
            'java', 'py', 'c', 'cpp', 'go', 'php',
            'sql', 'md', 'log'
        ];
        
        this.maxFileSize = 100 * 1024 * 1024; // 100MB
    }

    async parseFile(file) {
        // Check file size
        if (file.size > this.maxFileSize) {
            throw new Error(`File too large. Maximum ${this.maxFileSize / 1024 / 1024}MB allowed.`);
        }

        const extension = file.name.split('.').pop().toLowerCase();
        
        if (!this.supportedTypes.includes(extension)) {
            throw new Error(`Unsupported file type: .${extension}`);
        }

        try {
            const formData = new FormData();
            formData.append('file', file);

            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Upload failed');
            }

            const result = await response.json();
            return result.content;
        } catch (error) {
            throw new Error(`Failed to parse file: ${error.message}`);
        }
    }

    // Local parsing fallback for supported text formats
    parseTextFile(content, extension) {
        try {
            switch (extension) {
                case 'json':
                    return JSON.stringify(JSON.parse(content), null, 2);
                case 'csv':
                    return this.formatCSV(content);
                case 'xml':
                    return this.formatXML(content);
                case 'html':
                    return this.stripHTML(content);
                case 'md':
                    return this.formatMarkdown(content);
                case 'log':
                    return this.formatLog(content);
                default:
                    return content;
            }
        } catch (error) {
            throw new Error(`Failed to parse ${extension} file: ${error.message}`);
        }
    }

    formatCSV(content) {
        // Format CSV as tab-separated text for better display
        const lines = content.split('\n');
        const formatted = lines.map(line => {
            const cols = line.split(',').map(c => c.trim());
            return cols.join('\t');
        });
        return formatted.join('\n');
    }

    formatXML(content) {
        // Simple XML formatting (convert to readable text)
        const text = content
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        return text;
    }

    stripHTML(content) {
        // Remove HTML tags and extract text
        const temp = document.createElement('div');
        temp.innerHTML = content;
        return temp.textContent || temp.innerText || '';
    }

    formatMarkdown(content) {
        // Convert markdown to plain text (simple)
        return content
            .replace(/#{1,6}\s/g, '')
            .replace(/\*\*/g, '')
            .replace(/\*/g, '')
            .replace(/__/g, '')
            .replace(/_/g, '')
            .replace(/~~/g, '')
            .replace(/`{1,3}/g, '')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    }

    formatLog(content) {
        // Format log files - just ensure consistent line endings
        return content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }

    // Detect file encoding
    detectEncoding(buffer) {
        const bytes = new Uint8Array(buffer);
        // Check for BOM
        if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
            return 'UTF-8';
        }
        // Check for UTF-16
        if (bytes[0] === 0xFF && bytes[1] === 0xFE) {
            return 'UTF-16LE';
        }
        if (bytes[0] === 0xFE && bytes[1] === 0xFF) {
            return 'UTF-16BE';
        }
        // Default to UTF-8
        return 'UTF-8';
    }

    // Get file information
    getFileInfo(file) {
        return {
            name: file.name,
            size: this.formatFileSize(file.size),
            type: file.type,
            extension: file.name.split('.').pop().toLowerCase()
        };
    }

    formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
        return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB';
    }

    // Extract preview for large files
    extractPreview(content, maxLines = 100) {
        const lines = content.split('\n');
        if (lines.length <= maxLines) {
            return content;
        }
        const preview = lines.slice(0, maxLines).join('\n');
        return preview + `\n\n... (${lines.length - maxLines} more lines)`;
    }
}
