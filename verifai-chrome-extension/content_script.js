/**
 * VerifAI Chrome Extension - Content Script
 * 
 * Runs on all web pages and provides text selection functionality.
 */

// Listen for messages from the popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getSelection') {
    const selectedText = window.getSelection().toString().trim();
    sendResponse(selectedText);
  }
  
  // Return true to indicate we will send a response asynchronously
  return true;
});
