const fs = require('fs');
const path = require('path');

const logFilePath = path.join(__dirname, 'log.txt');

function logToFile(message) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}\n`;

  fs.appendFile(logFilePath, logMessage, (err) => {
    if (err) {
      console.error('خطا در نوشتن لاگ:', err);
    }
  });
}

module.exports = {logToFile};
