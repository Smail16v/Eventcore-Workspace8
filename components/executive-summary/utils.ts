export const convertToMarkdown = (rows: string[][]): string => {
    let md = '';
    let inTable = false;
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        
        if (row.length === 0) {
            if (inTable) {
                md += '\n';
                inTable = false;
            }
            md += '\n';
            continue;
        }
        if (row.length === 1) {
            if (inTable) {
                md += '</div>\n\n';
                inTable = false;
            }
            const text = row[0];
            if (text.startsWith('---') || text.startsWith('------------------------------------------------')) {
                md += `\n<hr class="my-8 border-slate-200 dark:border-slate-800" />\n\n`;
            } else if (text.match(/^(Q\d+|[A-Z0-9_]+) - /)) {
                md += `<h3 class="text-xl font-bold text-blue-600 dark:text-blue-400 mt-8 mb-4">${text.replace(' - ', ' ')}</h3>\n\n`;
            } else if (text === 'EVENT METADATA' || text === 'EXTRACTED QUESTIONS & METRICS') {
                md += `<h2 class="text-2xl font-bold text-indigo-900 dark:text-indigo-300 mt-12 mb-6 pb-2 border-b border-slate-200 dark:border-slate-800">${text}</h2>\n\n`;
            } else {
                md += `<p class="text-slate-700 dark:text-slate-300 leading-relaxed mb-6">${text}</p>\n\n`;
            }
            continue;
        }
        if (['Report:', 'Event:', 'Year:', 'Dates:', 'Total Respondents:', 'Avg Duration:', 'Engagement:', 'Executive Summary:', 'Sentiment:', 'Name', 'Respondents'].includes(row[0])) {
            if (inTable) {
                md += '</div>\n\n';
                inTable = false;
            }
            
            if (row[0] === 'Name') {
                md += `<div class="grid grid-cols-2 md:grid-cols-4 gap-4 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl mb-8 border border-slate-100 dark:border-slate-800">\n`;
                for (let j = 0; j < row.length; j++) {
                    md += `  <div>\n    <div class="text-xs text-slate-500 dark:text-slate-400 mb-1">${row[j]}</div>\n    <div class="font-medium text-slate-900 dark:text-white">${rows[i+1][j]}</div>\n  </div>\n`;
                }
                md += `</div>\n\n`;
                i++;
                continue;
            }
            
            md += `<div class="mb-4"><strong class="text-slate-900 dark:text-white">${row[0]}</strong> <span class="text-slate-700 dark:text-slate-300">${row[1] || ''}</span></div>\n\n`;
            continue;
        }
        if (!inTable) {
            inTable = true;
            md += `<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden mb-8">\n`;
        } 
        md += `<div class="flex justify-between items-center py-3 px-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20"><span class="text-slate-600 dark:text-slate-300 font-medium">${row[0]}</span><span class="font-bold text-slate-900 dark:text-white">${row[1] || ''}</span></div>\n`;
    }
    
    if (inTable) md += '</div>\n\n';
    return md;
};

export const injectResizeScript = (html: string) => {
    if (!html) return '';
    if (html.includes('resize-iframe')) return html;
    const script = `
        <style>
            body { margin: 0; padding: 0; }
            ::-webkit-scrollbar { display: none; }
            * { -ms-overflow-style: none; scrollbar-width: none; }
        </style>
        <script>
            (function() {
                const sendSize = () => {
                    const height = document.documentElement.scrollHeight || document.body.scrollHeight;
                    const width = document.body.scrollWidth || document.documentElement.scrollWidth;
                    window.parent.postMessage({ type: 'resize-iframe', height, width }, '*');
                };
                window.addEventListener('load', sendSize);
                window.addEventListener('resize', sendSize);
                const observer = new MutationObserver(sendSize);
                observer.observe(document.body, { childList: true, subtree: true, attributes: true });
            })();
        </script>
    `;
    if (html.includes('</body>')) {
        return html.replace('</body>', `${script}</body>`);
    }
    return html + script;
};
