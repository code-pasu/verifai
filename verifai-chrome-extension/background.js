/**
 * VerifAI Chrome Extension - Background Service Worker
 * 
 * Handles background tasks and extension lifecycle events.
 */

// Extension installation handler
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    console.log('VerifAI extension installed');
    
    // Set default settings
    chrome.storage.local.set({
      verifai_settings: {
        apiEndpoint: 'http://localhost:5000',
        autoDetect: true,
        theme: 'dark',
      },
    });
  } else if (details.reason === 'update') {
    console.log('VerifAI extension updated to version', chrome.runtime.getManifest().version);
  }
});

// Handle any errors
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Future: Add any background message handling here
  return true;
});
