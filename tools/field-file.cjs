const fs = require('node:fs');
module.exports = ({ backgroundRef, backgroundBundle = 'battlefields' }) =>
    backgroundRef +
    (fs.existsSync('assets/' + backgroundBundle + '/' + backgroundRef + '.png') ? '.png' : '.jpg');
