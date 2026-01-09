// Content script for Feishu knowledge clipper
// Detects Feishu document pages and injects functionality

(function() {
    'use strict';

    // Check if we're on a Feishu document page
    function isFeishuDocPage() {
        return window.location.hostname.includes('feishu.cn') && 
               (window.location.pathname.includes('/docx/') || 
                window.location.pathname.includes('/sheets/') || 
                window.location.pathname.includes('/mindnote/') || 
                window.location.pathname.includes('/base/') || 
                window.location.pathname.includes('/wiki/'));
    }

    // Get document type from URL
    function getDocType() {
        const path = window.location.pathname;
        if (path.includes('/docx/')) return 'docx';
        if (path.includes('/sheets/')) return 'sheet';
        if (path.includes('/mindnote/')) return 'mindnote';
        if (path.includes('/base/')) return 'bitable';
        if (path.includes('/wiki/')) return 'wiki';
        return 'unknown';
    }

    // Extract document token from URL
    function getDocToken() {
        const path = window.location.pathname;
        const match = path.match(/\/([a-zA-Z]+)\/([a-zA-Z0-9]+)/);
        return match ? match[2] : null;
    }

    // Extract content from document
    async function extractDocContent() {
        const docType = getDocType();
        
        switch (docType) {
            case 'docx':
                return extractDocxContent();
            case 'sheet':
                return extractSheetContent();
            case 'mindnote':
                return extractMindnoteContent();
            case 'bitable':
                return extractBitableContent();
            default:
                return { text: '无法提取此类型文档的内容', html: '' };
        }
    }

    // Extract content from docx
    function extractDocxContent() {
        // Try to find the main content container
        const contentContainer = document.querySelector('.ProseMirror');
        if (contentContainer) {
            const text = contentContainer.textContent;
            const html = contentContainer.innerHTML;
            return { text, html, type: 'docx' };
        }
        return { text: '无法提取文档内容', html: '', type: 'docx' };
    }

    // Extract content from sheet
    function extractSheetContent() {
        // Try to find the main table content
        const tableContainer = document.querySelector('.sheet-container');
        if (tableContainer) {
            const text = tableContainer.textContent;
            const html = tableContainer.innerHTML;
            return { text, html, type: 'sheet' };
        }
        return { text: '无法提取表格内容', html: '', type: 'sheet' };
    }

    // Extract content from mindnote
    function extractMindnoteContent() {
        // Try to find the mindnote content
        const mindnoteContainer = document.querySelector('.mindnote-container');
        if (mindnoteContainer) {
            const text = mindnoteContainer.textContent;
            const html = mindnoteContainer.innerHTML;
            return { text, html, type: 'mindnote' };
        }
        return { text: '无法提取思维导图内容', html: '', type: 'mindnote' };
    }

    // Extract content from bitable
    function extractBitableContent() {
        // Try to find the bitable content
        const bitableContainer = document.querySelector('.bitable-container');
        if (bitableContainer) {
            const text = bitableContainer.textContent;
            const html = bitableContainer.innerHTML;
            return { text, html, type: 'bitable' };
        }
        return { text: '无法提取多维表格内容', html: '', type: 'bitable' };
    }

    // Extract metadata from page
    function extractMetadata() {
        const title = document.title;
        const url = window.location.href;
        const docType = getDocType();
        const docToken = getDocToken();
        
        // Try to find the owner/author
        let owner = '';
        const ownerElement = document.querySelector('.user-info .name');
        if (ownerElement) {
            owner = ownerElement.textContent;
        }
        
        return { title, url, docType, docToken, owner };
    }

    // Create the floating archive button
    function createArchiveButton() {
        if (document.querySelector('#feishu-clipper-button')) {
            return; // Button already exists
        }

        const button = document.createElement('div');
        button.id = 'feishu-clipper-button';
        button.innerHTML = '📋 存档';
        button.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #4285f4;
            color: white;
            border: none;
            border-radius: 4px;
            padding: 10px 15px;
            cursor: pointer;
            z-index: 10000;
            font-size: 14px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.2);
            transition: background-color 0.2s;
            display: flex;
            align-items: center;
            gap: 5px;
        `;

        // 添加旋转动画样式
        const style = document.createElement('style');
        style.textContent = `
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            .spinner {
                display: inline-block;
                width: 16px;
                height: 16px;
                border: 2px solid rgba(255,255,255,0.3);
                border-radius: 50%;
                border-top-color: white;
                animation: spin 1s linear infinite;
            }
        `;
        document.head.appendChild(style);
        
        button.addEventListener('mouseover', () => {
            button.style.backgroundColor = '#3367d6';
        });
        
        button.addEventListener('mouseout', () => {
            button.style.backgroundColor = '#4285f4';
        });
        
        button.addEventListener('click', async () => {
            try {
                // Show loading state with spinner animation
                button.innerHTML = '<div class="spinner"></div> 处理中...';
                button.disabled = true;
                button.style.cursor = 'wait';
                
                // Extract document data
                const metadata = extractMetadata();
                const content = await extractDocContent();
                
                // Combine all data
                const docData = {
                    ...metadata,
                    ...content,
                    timestamp: Date.now()
                };
                
                // Send message to background script to handle archiving
                const result = await chrome.runtime.sendMessage({
                    action: 'archiveDocument',
                    documentData: docData
                });
                
                if (result.success) {
                    button.innerHTML = '✅ 已存档';
                    button.style.backgroundColor = '#34a853';
                    button.style.cursor = 'pointer';
                    setTimeout(() => {
                        button.innerHTML = '📋 存档';
                        button.style.backgroundColor = '#4285f4';
                        button.disabled = false;
                    }, 2000);
                } else {
                    let errorMsg = '存档失败';
                    // 根据错误类型提供更具体的提示
                    if (result.error.includes('登录已过期')) {
                        errorMsg = '登录已过期，请重新登录';
                    } else if (result.error.includes('权限不足')) {
                        errorMsg = '权限不足，无法存档';
                    } else if (result.error.includes('服务器错误')) {
                        errorMsg = '服务器错误，请稍后重试';
                    } else if (result.error.includes('没有找到可用的知识库')) {
                        errorMsg = '没有找到可用的知识库';
                    } else if (result.error.includes('缺少必要参数')) {
                        errorMsg = '参数错误，请重试';
                    } else if (result.error.includes('资源不存在')) {
                        errorMsg = '请求的资源不存在';
                    } else if (result.error.includes('网络请求失败')) {
                        errorMsg = '网络连接失败，请检查网络';
                    } else if (result.error.includes('无法连接到服务器')) {
                        errorMsg = '本地服务器未运行，请启动服务器';
                    }
                    
                    button.innerHTML = `❌ ${errorMsg}`;
                    button.style.backgroundColor = '#ea4335';
                    button.style.cursor = 'pointer';
                    button.title = result.error; // 鼠标悬停显示详细错误
                    setTimeout(() => {
                        button.innerHTML = '📋 存档';
                        button.style.backgroundColor = '#4285f4';
                        button.disabled = false;
                        button.title = '';
                    }, 3000);
                    console.error('存档失败:', result.error);
                }
            } catch (error) {
                console.error('Error sending archive message:', error);
                
                let errorMsg = '操作出错';
                if (error.message.includes('Failed to fetch')) {
                    if (error.message.includes('ERR_CONNECTION_REFUSED')) {
                        errorMsg = '本地服务器未运行，请启动服务器';
                    } else {
                        errorMsg = '网络连接失败，请检查网络设置';
                    }
                } else if (error.message.includes('Extension context invalidated')) {
                    errorMsg = '扩展上下文无效，请刷新页面';
                } else if (error.message.includes('No matching message handler')) {
                    errorMsg = '扩展未正确加载，请刷新页面';
                } else if (error.message.includes('Cannot read properties')) {
                    errorMsg = '页面结构变化，请刷新后重试';
                }
                
                button.innerHTML = `❌ ${errorMsg}`;
                button.style.backgroundColor = '#ea4335';
                button.style.cursor = 'pointer';
                button.title = error.message;
                setTimeout(() => {
                    button.innerHTML = '📋 存档';
                    button.style.backgroundColor = '#4285f4';
                    button.disabled = false;
                    button.title = '';
                }, 3000);
            }
        });

        document.body.appendChild(button);
    }

    // Handle SPA page changes
    function monitorPageChanges() {
        let currentPath = window.location.pathname;
        
        setInterval(() => {
            if (window.location.pathname !== currentPath) {
                currentPath = window.location.pathname;
                
                // Remove existing button if it exists
                const existingButton = document.querySelector('#feishu-clipper-button');
                if (existingButton) {
                    existingButton.remove();
                }
                
                // Add button again if we're on a Feishu doc page
                if (isFeishuDocPage()) {
                    setTimeout(createArchiveButton, 1000); // Wait for page to load
                }
            }
        }, 1000);
    }

    // Initialize the extension functionality
    function init() {
        if (isFeishuDocPage()) {
            createArchiveButton();
            monitorPageChanges();
        }
    }

    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === 'getDocumentData') {
            // Extract and send document data
            const metadata = extractMetadata();
            extractDocContent().then(content => {
                sendResponse({
                    success: true,
                    data: {
                        ...metadata,
                        ...content
                    }
                });
            }).catch(error => {
                sendResponse({
                    success: false,
                    error: '无法提取文档数据: ' + error.message
                });
            });
            return true; // Keep message channel open
        }
    });

    // Wait for page to load then initialize
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();