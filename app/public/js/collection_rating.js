var oldarray = [];
var checkDuplicationcollection;
var areviewsCollectionRequestPending = false;
var areviewsCollectionRefreshPending = false;

function finishAreviewsCollectionRequest() {
    areviewsCollectionRequestPending = false;
    if (areviewsCollectionRefreshPending) {
        areviewsCollectionRefreshPending = false;
        show_infiniti_areviews();
    }
}

// ─── Core Init ───────────────────────────────────────────────────────────────
function initAreviews() {
    if (typeof checkDuplicationcollection === 'undefined') {
        checkDuplicationcollection = false;
        console.log('areviews rating loaded');

        var items = document.querySelectorAll('.areviews_product_item');
        if (items.length > 0) {
            var productsIDs = Array.from(items)
                .map(function (el) { return el.dataset.productId; })
                .filter(function (id) { return id && id.trim() !== ''; });

            // ✅ Deduplicate IDs before sending — prevents server returning same product twice
            productsIDs = productsIDs.filter(function (id, index, self) {
                return self.indexOf(id) === index;
            });

            oldarray = productsIDs;

            var params = new URLSearchParams();
            productsIDs.forEach(function (id) { params.append('ids[]', id); });
            params.append('collection_reviews', 'collection_reviews');

            areviewsCollectionRequestPending = true;
            fetch('/apps/aliexpress_reviews', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params.toString()
            })
                .then(function (response) { return response.json(); })
                .then(function (data) {
                    var star_color = data.desing.star_color;

                    var styleEl = document.createElement('style');
                    styleEl.textContent =
                        '.areviews_product_item{grid-column: 1 / -1; justify-self: stretch;}' +
                        '.areviews_rating font { margin-left: 2px; }' +
                        '.areviews_rating{font-size: 14px;}' +
                        '.rating,.rating-text,.rating-count{display:none !important;}' +
                        '.areviews_product_item .fa,.areviews_product_item .fa-star-half-o:before,' +
                        '.areviews_product_item .fa-star-o:before,.areviews_product_item .fa-star:before' +
                        '{font-family: FontAwesome!important;font-size: ' + data.desing.icon_size + 'px;}' +
                        '.areviews_product_item .fal:before,.areviews_product_item .fab:before,' +
                        '.areviews_product_item .far:before,.areviews_product_item .fas:before' +
                        '{font-weight: inherit!important;}' +
                        '.areviews_product_item .fal:before,.areviews_product_item .fab:before,' +
                        '.areviews_product_item .far:before,.areviews_product_item .fas:before,' +
                        '.areviews_product_item .far,.areviews_product_item .fas' +
                        "{font-family: 'Font Awesome 5 Free'!important;font-size: " + data.desing.icon_size + 'px;}' +
                        '.areviews_product_item .no_icon{color: #9e9e9e !important;}' +
                        '.areviews_product_item .half_icon{' +
                        '-webkit-text-fill-color:transparent;-moz-text-fill-color:transparent;text-fill-color:transparent;' +
                        'background:-webkit-linear-gradient(to right,' + star_color + ' 50%,#9e9e9e 50%);' +
                        'background:-o-linear-gradient(to right,' + star_color + ' 50%,#9e9e9e 50%);' +
                        'background:-moz-linear-gradient(to right,' + star_color + ' 50%,#9e9e9e 50%);' +
                        'background:linear-gradient(to right,' + star_color + ' 50%,#9e9e9e 50%);' +
                        'color:transparent!important;-webkit-background-clip:text;background-clip:text;}' +
                        '@media(max-width:420px){' +
                        '.areviews_product_item .fal:before,.areviews_product_item .fab:before,' +
                        '.areviews_product_item .far:before,.areviews_product_item .fas:before,' +
                        '.areviews_product_item .far,.areviews_product_item .fas{font-size:12px!important;}' +
                        '.areviews_rating{font-size:12px;}}';
                    document.head.appendChild(styleEl);

                    Object.keys(data).forEach(function (index) {
                        var element = data[index];
                        var reviews_name = '', left_bracket = '', right_bracket = '';
                        if (typeof element.comments_count !== 'undefined') {
                            if (1 == data.desing.s_status) {
                                reviews_name = element.comments_count.replace(',', '') > 1
                                    ? data.desing.plural_reviews
                                    : data.desing.reviews_name;
                            } else {
                                reviews_name = data.desing.reviews_name;
                                left_bracket = '(';
                                right_bracket = ')';
                            }
                            document.querySelectorAll('.areviews_stars' + element.product_id).forEach(function (starEl) {
                                if (starEl.querySelector('.areviews_rating') === null) {
                                    starEl.insertAdjacentHTML('beforeend',
                                        '<div class="areviews_rating" style="margin-top: 5px;">' +
                                        get_starts(element.average, data.desing) +
                                        '<span style="' + data.desing.reviews_style + '"> ' +
                                        left_bracket + element.comments_count + right_bracket + ' ' + reviews_name +
                                        '</span></div>'
                                    );
                                }
                            });
                        }
                    });
                })
                .catch(function (err) { console.warn('areviews fetch error:', err); })
                .finally(finishAreviewsCollectionRequest);
        }
    }
}

// ─── Star generation ─────────────────────────────────────────────────────────
function get_starts(rating, design) {
    var counter = 0;
    var data = '';

    if ('stars' == design.rating_style) {
        for (var rate = 0; rate < ~~rating; rate++) {
            data += '<i style="margin-left: 2px; color:' + design.star_color + ';" class="fas fa-star" aria-hidden="true"></i>';
        }
        if (rating - 5 < 0) {
            for (var rate1 = 0; rate1 < 5 - rating; rate1++) {
                if (rate1 < 5 - rating && -1 !== (5 - rating).toString().indexOf('.') && 0 === counter) {
                    if (rating % 1 != 0 && rating.toString().split('.')[1] >= 8) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="fas fa-star" aria-hidden="true"></i>';
                    } else if (rating % 1 != 0 && rating.toString().split('.')[1] <= 2) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="far fa-star" aria-hidden="true"></i>';
                    } else {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="fas fa-star-half-alt" aria-hidden="true"></i>';
                    }
                } else {
                    data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="far fa-star" aria-hidden="true"></i>';
                }
                counter++;
            }
        }

    } else if ('custom' == design.rating_style) {
        for (var rate = 0; rate < ~~rating; rate++) {
            data += '<i style="margin-left: 2px; color:' + design.star_color + ';" class="' + design.custom_icon + '" aria-hidden="true"></i>';
        }
        if (rating - 5 < 0) {
            for (var rate1 = 0; rate1 < 5 - rating; rate1++) {
                if (rate1 < 5 - rating && -1 !== (5 - rating).toString().indexOf('.') && 0 === counter) {
                    if (rating % 1 != 0 && rating.toString().split('.')[1] >= 8) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="' + design.custom_icon + '" aria-hidden="true"></i>';
                    } else if (rating % 1 != 0 && rating.toString().split('.')[1] <= 2) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="no_icon ' + design.custom_icon + '" aria-hidden="true"></i>';
                    } else {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="half_icon ' + design.custom_icon + '" aria-hidden="true"></i>';
                    }
                } else {
                    data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="no_icon ' + design.custom_icon + '" aria-hidden="true"></i>';
                }
                counter++;
            }
        }

    } else {
        for (var rate = 0; rate < ~~rating; rate++) {
            data += '<i style="margin-left: 2px; color:' + design.star_color + ';" class="' + design.rating_style + '" aria-hidden="true"></i>';
        }
        if (rating - 5 < 0) {
            for (var rate1 = 0; rate1 < 5 - rating; rate1++) {
                if (rate1 < 5 - rating && -1 !== (5 - rating).toString().indexOf('.') && 0 === counter) {
                    if (rating % 1 != 0 && rating.toString().split('.')[1] >= 8) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="' + design.rating_style + '" aria-hidden="true"></i>';
                    } else if (rating % 1 != 0 && rating.toString().split('.')[1] <= 2) {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="no_icon ' + design.rating_style + '" aria-hidden="true"></i>';
                    } else {
                        data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="half_icon ' + design.rating_style + '" aria-hidden="true"></i>';
                    }
                } else {
                    data += '<i style="margin-left: 2px;color:' + design.star_color + ';" class="no_icon ' + design.rating_style + '" aria-hidden="true"></i>';
                }
                counter++;
            }
        }
    }

    return data;
}

// ─── Script loader ────────────────────────────────────────────────────────────
function load_areviws_app(script_url, callback) {
    var script_tag = document.createElement('script');
    script_tag.type = 'text/javascript';
    script_tag.readyState
        ? script_tag.onreadystatechange = function () {
            if ('loaded' != script_tag.readyState && 'complete' != script_tag.readyState) return;
            script_tag.onreadystatechange = null;
            callback();
        }
        : script_tag.onload = function () { callback(); };
    script_tag.src = script_url;
    document.getElementsByTagName('head')[0].appendChild(script_tag);
}

// ─── Polling interval ─────────────────────────────────────────────────────────
var arevrefreshId = setInterval(function () {
    if (document.getElementsByClassName('areviews_product_item').length > 0) {
        var areviews_timer = 0;
        if (window.location.href.indexOf('products') >= 0) areviews_timer = 1200;

        setTimeout(function () {
            var crawlerAgentRegex = /(bot|googlebot|crawler|spider|robot|crawling|googlebot\/|Googlebot-Mobile|Googlebot-Image|Google favicon|Mediapartners-Google|bingbot|slurp|java|wget|curl|Commons-HttpClient|Python-urllib|libwww|httpunit|nutch|phpcrawl|msnbot|jyxobot|FAST-WebCrawler|FAST Enterprise Crawler|biglotron|teoma|convera|seekbot|gigablast|exabot|ngbot|ia_archiver|GingerCrawler|webmon |httrack|webcrawler|grub.org|UsineNouvelleCrawler|antibot|netresearchserver|speedy|fluffy|bibnum.bnf|findlink|msrbot|panscient|yacybot|AISearchBot|IOI|ips-agent|tagoobot|MJ12bot|dotbot|woriobot|yanga|buzzbot|mlbot|yandexbot|purebot|Linguee Bot|Voyager|CyberPatrol|voilabot|baiduspider|citeseerxbot|spbot|twengabot|postrank|turnitinbot|scribdbot|page2rss|sitebot|linkdex|Adidxbot|blekkobot|ezooms|dotbot|Mail.RU_Bot|discobot|heritrix|findthatfile|europarchive.org|NerdByNature.Bot|sistrix crawler|ahrefsbot|Aboundex|domaincrawler|wbsearchbot|summify|ccbot|edisterbot|seznambot|ec2linkfinder|gslfbot|aihitbot|intelium_bot|facebookexternalhit|yeti|RetrevoPageAnalyzer|lb-spider|sogou|lssbot|careerbot|wotbox|wocbot|ichiro|DuckDuckBot|lssrocketcrawler|drupact|webcompanycrawler|acoonbot|openindexspider|gnam gnam spider|web-archive-net.com.bot|backlinkcrawler|coccoc|integromedb|content crawler spider|toplistbot|seokicks-robot|it2media-domain-crawler|ip-web-crawler.com|siteexplorer.info|elisabot|proximic|changedetection|blexbot|arabot|WeSEE:Search|niki-bot|CrystalSemanticsBot|rogerbot|360Spider|psbot|InterfaxScanBot|Lipperhey SEO Service|CC Metadata Scaper|g00g1e.net|GrapeshotCrawler|urlappendbot|brainobot|fr-crawler|binlar|SimpleCrawler|Livelapbot|Twitterbot|cXensebot|smtbot|bnf.fr_bot|A6-Indexer|ADmantX|Facebot|Twitterbot|OrangeBot|memorybot|AdvBot|MegaIndex|SemanticScholarBot|ltx71|nerdybot|xovibot|BUbiNG|Qwantify|archive.org_bot|Applebot|TweetmemeBot|crawler4j|findxbot|SemrushBot|yoozBot|lipperhey|y!j-asr|Domain Re-Animator Bot|AddThis)/i;

            if (!crawlerAgentRegex.test(navigator.userAgent)) {
                initAreviews();

                var css = document.createElement('link');
                css.href = 'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.11.2/css/all.min.css';
                css.rel = 'stylesheet';
                css.type = 'text/css';
                document.getElementsByTagName('head')[0].appendChild(css);
            }

            clearInterval(arevrefreshId);
        }, areviews_timer);

        clearInterval(arevrefreshId);
    }
}, 200);

// ─── Infinite scroll handler ──────────────────────────────────────────────────
function show_infiniti_areviews() {
    if (typeof checkDuplicationcollection === 'undefined') return;
    if (areviewsCollectionRequestPending) {
        areviewsCollectionRefreshPending = true;
        return;
    }
    var items = document.querySelectorAll('.areviews_product_item');

    var productsIDs = Array.from(items)
        .filter(function (el) {
            return el.querySelector('.areviews_rating') === null
                && el.dataset.productId
                && el.dataset.productId.trim() !== '';
        })
        .map(function (el) { return el.dataset.productId; });

    oldarray.push.apply(oldarray, productsIDs);

    var array3 = productsIDs.filter(function (element) {
        return oldarray.indexOf(element) !== -1;
    });

    // ✅ Deduplicate before sending
    array3 = array3.filter(function (id, index, self) {
        return self.indexOf(id) === index;
    });

    if (!array3 || array3.length === 0) return 0;

    var params = new URLSearchParams();
    array3.forEach(function (id) { params.append('ids[]', id); });
    params.append('collection_reviews', 'collection_reviews');

    areviewsCollectionRequestPending = true;
    fetch('/apps/aliexpress_reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
    })
        .then(function (response) { return response.json(); })
        .then(function (data) {
            Object.keys(data).forEach(function (index) {
                var element = data[index];
                var reviews_name;
                if (typeof element.comments_count !== 'undefined') {
                    reviews_name = 1 == data.desing.s_status && element.comments_count.replace(',', '') > 1
                        ? data.desing.plural_reviews
                        : data.desing.reviews_name;

                    document.querySelectorAll('.areviews_stars' + element.product_id).forEach(function (starEl) {
                        var existing = starEl.querySelector('.areviews_rating');
                        if (existing) existing.remove();
                        starEl.insertAdjacentHTML('beforeend',
                            '<div class="areviews_rating" style="margin-top: 5px;">' +
                            get_starts(element.average, data.desing) +
                            '<span style="' + data.desing.reviews_style + '"> ' +
                            element.comments_count + ' ' + reviews_name +
                            '</span></div>'
                        );
                    });
                }
            });
        })
        .catch(function (err) { console.warn('areviews infinite fetch error:', err); })
        .finally(finishAreviewsCollectionRequest);
}

// New card containers use the same renderer after filtering, paging or lazy section loads.
if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    var areviewsCollectionRefreshTimer;
    new MutationObserver(function (mutations) {
        if (typeof checkDuplicationcollection === 'undefined') return;
        var cardsAdded = mutations.some(function (mutation) {
            return Array.from(mutation.addedNodes).some(function (node) {
                return node.nodeType === 1 && (node.matches('.areviews_product_item')
                    || node.querySelector('.areviews_product_item'));
            });
        });
        if (cardsAdded) {
            clearTimeout(areviewsCollectionRefreshTimer);
            areviewsCollectionRefreshTimer = setTimeout(show_infiniti_areviews, 100);
        }
    }).observe(document.documentElement, {childList: true, subtree: true});
}
