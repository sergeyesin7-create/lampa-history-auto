
(function () {
    'use strict';

    var PREFIX = '[CleanWatchedMovies]';
    var started = false;
    var attempts = 0;

    function log(message) {
        console.log(PREFIX, message);
    }

    function notify(message) {
        if (window.Lampa && Lampa.Noty && Lampa.Noty.show) {
            Lampa.Noty.show(message);
        }
        log(message);
    }

    function normalizeId(value) {
        if (value === undefined || value === null) return '';

        return String(value)
            .replace(/^(movie|tv)_/, '')
            .trim();
    }

    function parseData(value) {
        if (!value) return null;

        if (typeof value === 'object') return value;

        try {
            return JSON.parse(value);
        } catch (e) {
            return null;
        }
    }

    function getHistoryPage(page) {
        return new Promise(function (resolve, reject) {
            Lampa.Account.Api.watchHistory(
                {
                    page: page,
                    filter: 'movie',
                    group: 'card'
                },
                resolve,
                reject
            );
        });
    }

    async function getAllMovieHistory() {
        var ids = new Set();
        var page = 1;
        var totalPages = 1;

        while (page <= totalPages) {
            var result = await getHistoryPage(page);

            var cards = result && result.results
                ? result.results
                : [];

            cards.forEach(function (card) {
                var id = normalizeId(
                    card.id ||
                    (card.watch_history && card.watch_history.card_id)
                );

                if (id) ids.add(id);
            });

            totalPages = Number(result.total_pages) || 1;
            page++;
        }

        return ids;
    }

    async function getBookmarks() {
        var response = await Lampa.Account.Api.load(
            'bookmarks/dump',
            {
                dataType: 'text'
            }
        );

        var data = parseData(response);

        if (!data || !Array.isArray(data.bookmarks)) {
            throw new Error('Не удалось прочитать список закладок CUB');
        }

        return data.bookmarks;
    }

    function isDefinitelyTv(card) {
        if (!card) return true;

        if (card.type === 'tv' || card.media_type === 'tv') {
            return true;
        }

        if (
            card.number_of_seasons ||
            card.first_air_date
        ) {
            return true;
        }

        return false;
    }

    async function removeBookmark(bookmark, card) {
        var cardId = card.id;

        if (cardId === undefined || cardId === null) {
            cardId = normalizeId(bookmark.card_id);
        }

        if (!cardId || !bookmark.id) {
            throw new Error('У закладки отсутствует id или card_id');
        }

        return Lampa.Account.Api.load(
            'bookmarks/remove',
            {},
            {
                type: 'book',
                data: JSON.stringify(card),
                card_id: cardId,
                id: bookmark.id
            }
        );
    }

    async function run() {
        if (started) return;
        started = true;

        try {
            if (
                !Lampa.Account ||
                !Lampa.Account.Api ||
                !Lampa.Account.Permit ||
                !Lampa.Account.Permit.sync
            ) {
                notify('Очистка: синхронизация CUB не активна');
                return;
            }

            notify('Очистка: загружаю историю фильмов…');

            var historyIds = await getAllMovieHistory();

            notify(
                'Очистка: в истории найдено фильмов — ' +
                historyIds.size
            );

            notify('Очистка: загружаю избранное…');

            var bookmarks = await getBookmarks();

            var candidates = bookmarks.filter(function (bookmark) {
                if (!bookmark || bookmark.type !== 'book') {
                    return false;
                }

                var card = parseData(bookmark.data);

                if (!card || isDefinitelyTv(card)) {
                    return false;
                }

                var id = normalizeId(
                    card.id !== undefined ? card.id : bookmark.card_id
                );

                return id && historyIds.has(id);
            });

            notify(
                'Очистка: найдено совпадений — ' +
                candidates.length
            );

            if (!candidates.length) {
                notify('Очистка завершена: удалять нечего');
                return;
            }

            var removed = 0;
            var failed = 0;

            for (var i = 0; i < candidates.length; i++) {
                var bookmark = candidates[i];
                var card = parseData(bookmark.data);

                try {
                    await removeBookmark(bookmark, card);
                    removed++;

                    notify(
                        'Удалено из избранного: ' +
                        removed + ' из ' + candidates.length
                    );
                } catch (error) {
                    failed++;
                    log('Ошибка удаления:', error);
                }
            }

            if (
                Lampa.Account.Bookmarks &&
                Lampa.Account.Bookmarks.update
            ) {
                await new Promise(function (resolve) {
                    Lampa.Account.Bookmarks.update(resolve);
                });
            }

            Lampa.Listener.send('state:changed', {
                target: 'favorite',
                reason: 'update'
            });

            notify(
                'Готово. Удалено: ' + removed +
                '. Ошибок: ' + failed + '.'
            );
        } catch (error) {
            log('Критическая ошибка:', error);

            notify(
                'Ошибка очистки: ' +
                (error.message || 'неизвестная ошибка')
            );

            started = false;
        }
    }

    function tryStart() {
        if (started) return;

        attempts++;

        if (
            window.Lampa &&
            Lampa.Account &&
            Lampa.Account.Api &&
            Lampa.Noty
        ) {
            run();
            return;
        }

        if (attempts < 40) {
            setTimeout(tryStart, 500);
        } else {
            log('Не удалось дождаться загрузки Lampa');
        }
    }

    if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') {
                tryStart();
            }
        });
    }

    setTimeout(tryStart, 1500);
})();

(function () {
    'use strict';

    var PLUGIN = 'Watched Movies Cleaner';
    var running = false;
    var completed = false;

    function notify(message) {
        if (window.Lampa && Lampa.Noty && Lampa.Noty.show) {
            Lampa.Noty.show(message);
        }
    }

    function log(message) {
        console.log('[' + PLUGIN + '] ' + message);
    }

    // Приведение ID к единому формату
    function normalizeId(id) {
        if (id === undefined || id === null) return '';

        return String(id)
            .replace(/^movie_/, '')
            .trim();
    }

    // Проверяем тип закладки
    function isMovie(bookmark) {
        var card = bookmark.data;

        if (typeof card === 'string') {
            try {
                card = JSON.parse(card);
            } catch (e) {
                return false;
            }
        }

        if (!card) return false;

        if (
            card.type === 'tv' ||
            card.media_type === 'tv' ||
            String(bookmark.card_id).indexOf('tv_') === 0
        ) {
            return false;
        }

        return (
            card.type === 'movie' ||
            card.media_type === 'movie' ||
            String(bookmark.card_id).indexOf('movie_') === 0 ||
            (!!card.title &&
                !card.name &&
                !card.first_air_date &&
                !card.number_of_seasons)
        );
    }

    // Получаем все страницы истории фильмов
    function getHistory(api) {
        var page = 1;
        var pages = 1;
        var ids = {};

        function loadPage() {
            return new Promise(function (resolve, reject) {

                api.watchHistory(
                    {
                        page: page,
                        filter: 'movie',
                        group: 'card'
                    },
                    function (result) {
                        var items = result.results || [];

                        items.forEach(function (card) {
                            if (card.watch_history &&
                                card.watch_history.card_id) {

                                ids[normalizeId(
                                    card.watch_history.card_id
                                )] = true;
                            }
                            else if (card.id) {
                                ids[normalizeId(card.id)] = true;
                            }
                        });

                        pages = Number(result.total_pages) || 1;

                        if (page < pages) {
                            page++;
                            loadPage().then(resolve).catch(reject);
                        }
                        else {
                            resolve(ids);
                        }
                    },
                    reject
                );
            });
        }

        return loadPage();
    }

    // Загружаем дамп CUB
    function getBookmarks(api) {
        return api.load('bookmarks/dump', {
            dataType: 'text'
        }).then(function (response) {

            var data = typeof response === 'string'
                ? JSON.parse(response)
                : response;

            if (!data || !Array.isArray(data.bookmarks)) {
                throw new Error('Некорректный формат bookmarks/dump');
            }

            return data.bookmarks;
        });
    }

    // Удаляем одну запись избранного через CUB
    function removeBookmark(api, bookmark) {
        var card = bookmark.data;

        if (typeof card === 'string') {
            card = JSON.parse(card);
        }

        return api.load('bookmarks/remove', {}, {
            type: 'book',
            id: bookmark.id,
            card_id: bookmark.card_id,
            data: JSON.stringify(card)
        }).then(function (result) {

            if (result && result.secuses === false) {
                throw new Error('CUB отклонил удаление: ' + bookmark.id);
            }

            return result;
        });
    }

    // Основная процедура
    function run() {
        if (running || completed) return;

        var account = Lampa.Account;

        if (!account ||
            !account.Permit ||
            !account.Permit.sync) {

            log('Синхронизация CUB недоступна');
            return;
        }

        running = true;

        notify('Проверка избранного...');

        Promise.all([
            getBookmarks(account.Api),
            getHistory(account.Api)
        ])
        .then(function (results) {

            var bookmarks = results[0];
            var history = results[1];

            // Только записи категории book
            var movies = bookmarks.filter(function (bookmark) {
                return bookmark.type === 'book' && isMovie(bookmark);
            });

            // Ищем совпадения по TMDB ID
            var matches = movies.filter(function (bookmark) {
                return !!history[normalizeId(bookmark.card_id)];
            });

            log('Фильмов в избранном: ' + movies.length);
            log('Совпадений с историей: ' + matches.length);

            if (!matches.length) {
                completed = true;
                running = false;
                notify('Проверка завершена. Совпадений нет.');
                return;
            }

            // Удаляем последовательно
            var index = 0;
            var removed = 0;

            function next() {
                if (index >= matches.length) {

                    // Обновляем локальный кэш Lampa
                    account.Bookmarks.update(function () {

                        if (Lampa.Listener) {
                            Lampa.Listener.send('state:changed', {
                                target: 'favorite',
                                reason: 'update'
                            });
                        }

                        completed = true;
                        running = false;

                        log('Удалено: ' + removed);

                        notify(
                            'Готово! Удалено фильмов: ' + removed
                        );
                    });

                    return;
                }

                var bookmark = matches[index++];

                removeBookmark(account.Api, bookmark)
                    .then(function () {
                        removed++;
                        next();
                    })
                    .catch(function (error) {
                        log('Ошибка удаления ID ' +
                            bookmark.id + ': ' + error.message);

                        running = false;

                        notify(
                            'Ошибка удаления. Удалено: ' + removed
                        );
                    });
            }

            next();
        })
        .catch(function (error) {

            running = false;

            log('Ошибка: ' + (error.message || error));

            notify('Ошибка проверки избранного');
        });
    }

    // Запуск после готовности Lampa
    if (window.appready) {
        run();
    }
    else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') {
                run();
            }
        });
    }

})();
