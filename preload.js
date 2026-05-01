const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('btcAdvisor', {
  getMarketData: ()      => ipcRenderer.invoke('get-market-data'),
  getConfig:     ()      => ipcRenderer.invoke('get-config'),
  updateConfig:  (cfg)   => ipcRenderer.invoke('update-config', cfg),
  checkNow:      ()      => ipcRenderer.invoke('check-now'),
  openBinance:   ()      => ipcRenderer.invoke('open-binance'),

  // Returns a cleanup function to remove the listener
  onMarketUpdate: (cb) => {
    const handler = (_, payload) => cb(payload);
    ipcRenderer.on('market-update', handler);
    return () => ipcRenderer.removeListener('market-update', handler);
  },
});
