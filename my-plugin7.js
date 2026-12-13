
(function () {
    'use strict';

    var NAME = 'Watched Movies Cleaner v2';
    var running = false;

    if (window.wmc_v2_loaded) return;
    window.wmc_v2_loaded = true;

    function log() {
        var args = Array.prototype.slice.call(arguments);
        args.unshift('[' + NAME + ']');
        console.log.apply(console, args);
    }

    // Нормализуем идентификатор карточки
    function getId(card) {
        if (!card) return '';

        var id = card.id ||
            (card.watch_history && card.watch_history.card_id);

        if (!id) return '';

        return String(id).replace(/^movie_/, '');
    }

    // Проверяем, что карточка является фильмом
    function isMovie(card) {
        if (!card) return false;

        if (card.media_type === 'tv' || card.type === 'tv') {
            return false;
        }

        if (card.first_air_date || card.number_of_seasons) {
            return false;
        }

        if (card.media_type === 'movie' || card.type === 'movie') {
            return true;
        }

        return !!card.title;
    }

    // Загружаем все страницы истории
    function loadHistory(api) {
        var page = 1;
        var totalPages = 1;
        var result = [];

        function next() {
            return new Promise(function (resolve, reject) {

                api.watchHistory(
                    {
                        page: page,
                        filter: 'movie',
                        group: 'card'
                    },
                    function (data) {
                        data = data || {};

                        var items = data.results || [];

                        result = result.concat(items);

                        totalPages = Number(data.total_pages) || 1;

                        log('История:', page, '/', totalPages,
                            'записей:', items.length);

                        if (page < totalPages && items.length) {
                            page++;
                            next().then(resolve).catch(reject);
                        } else {
                            resolve(result);
                        }
                    },
                    function (error) {
                        reject(error);
                    }
                );
            });
        }

        return next();
    }

    function start() {
        if (running) return;

        var account = Lampa.Account;

        if (!account || !account.Permit ||
            !account.Permit.sync) {
            log('Ошибка: синхронизация CUB не активна');
            return;
        }

        if (!account.Api.watchHistory ||
            !Lampa.Favorite.remove) {
            log('Не найдены необходимые методы Lampa API');
            return;
        }

        running = true;

        log('Начинаем проверку');

        // Обновляем локальный список из CUB
        account.Bookmarks.update(function () {

            var bookmarks = Lampa.Favorite.get({
                type: 'book'
            });

            var movies = bookmarks.filter(isMovie);

            log('Всего избранного:', bookmarks.length);
            log('Фильмов в избранном:', movies.length);

            loadHistory(account.Api)
                .then(function (history) {

                    var watched = {};

                    history.forEach(function (card) {
                        var id = getId(card);

                        if (id) watched[id] = true;
                    });

                    log('Фильмов в истории:', history.length);

                    // Ищем совпадения
                    var matches = movies.filter(function (card) {
                        return !!watched[getId(card)];
                    });

                    log('Совпадений:', matches.length);

                    if (!matches.length) {
                        log('Удалять нечего');

                        // Диагностические примеры
                        log('Пример избранного:', movies.slice(0, 3).map(function (c) {
                            return {
                                id: c.id,
                                title: c.title,
                                name: c.name,
                                type: c.type,
                                media_type: c.media_type
                            };
                        }));

                        log('Пример истории:', history.slice(0, 3).map(function (c) {
                            return {
                                id: c.id,
                                card_id: c.watch_history &&
                                    c.watch_history.card_id,
                                title: c.title,
                                name: c.name
                            };
                        }));

                        running = false;
                        return;
                    }

                    // Удаляем последовательно
                    var index = 0;
                    var removed = 0;

                    function removeNext() {
                        if (index >= matches.length) {
                            log('Все запросы удаления отправлены');
                            log('Инициировано удалений:', removed);

                            running = false;
                            return;
                        }

                        var card = matches[index++];

                        log('Удаляем:',
                            card.title || card.name,
                            'ID:', card.id);

                        try {
                            Lampa.Favorite.remove('book', card);
                            removed++;
                        } catch (error) {
                            log('Ошибка удаления:', error);
                        }

                        setTimeout(removeNext, 500);
                    }

                    removeNext();
                })
                .catch(function (error) {
                    log('Ошибка получения истории:', error);
                    running = false;
                });
        });
    }

    if (window.appready) {
        start();
    } else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') start();
        });
    }

})();
