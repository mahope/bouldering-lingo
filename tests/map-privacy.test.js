// The old site. The tests are in tests/faelles/map-privacy.js.
require('./faelles/map-privacy.js')({
    dir: require('node:path').join(__dirname, '..'),
    start(box) {
        box.run('page-extras.js'); // trackEvent, as on the page
        box.window.BL.track = (name, props) => box.window.trackEvent(name, props);
        box.run('gyms-page.js');
    },
    fit: { padding: [30, 30], maxZoom: 13 }
});
