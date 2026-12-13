
(function () {
    'use strict';

    var PLUGIN_NAME = 'Watched Movies Cleaner';
    var running = false;

    function log() {
        var args = Array.prototype.slice.call(arguments);
        args.unshift('[' + PLUGIN_NAME + ']');
        console.log.apply(console, args);
    }

    // Определяем, что карточка является фильмом
    function isMovie(card) {
        if (!card) return false;

        if (card.media_type === 'tv' || card.type === 'tv') {
            return false;
        }

        if (card.media_type === 'movie' || card.type === 'movie') {
            return true;
        }

        // TMDB: у фильмов title/release_date,
        // у сериалов name/first_air_date
        return !!(
            card.title &&
            !card.name &&
            !card.first_air_date &&
            !card.number_of_seasons
        );
    }

    // Получаем всю историю просмотров фильмов
    function loadHistory(api) {
        var page = 1;
        var totalPages = 1;
        var history = [];

        function loadPage() {
            return new Promise(function (resolve, reject) {
                api.watchHistory(
                    {
                        page: page,
                        filter: 'movie',
                        group: 'card'
                    },
                    function (result) {
                        result = result || {};

                        var items = result.results || [];

                        history = history.concat(items);

                        totalPages = Number(result.total_pages) || 1;

                        log(
                            'История: страница',
                            page,
                            'из',
                            totalPages
                        );

                        if (page < totalPages && items.length) {
                            page++;
                            loadPage().then(resolve).catch(reject);
                        } else {
                            resolve(history);
                        }
                    },
                    reject
                );
            });
        }

        return loadPage();
    }

    // Основная процедура
    function clean() {
        if (running) return;

        if (!window.Lampa ||
            !Lampa.Account ||
            !Lampa.Favorite) {
            log('Lampa API недоступен');
            return;
        }

        var account = Lampa.Account;
        var favorite = Lampa.Favorite;

        if (!account.Permit.sync) {
            log('Синхронизация CUB не активна. Работа отменена.');
            return;
        }

        running = true;

        log('Начинаем проверку избранного');

        // Обновляем закладки из CUB
        account.Bookmarks.update(function () {

            var bookmarks = account.Bookmarks.get({
                type: 'book'
            });

            // Только фильмы
            bookmarks = bookmarks.filter(isMovie);

            log('Фильмов в избранном:', bookmarks.length);

            loadHistory(account.Api)
                .then(function (history) {

                    var watched = {};

                    history.forEach(function (card) {
                        if (card.id) {
                            watched[String(card.id)] = true;
                        }
                    });

                    log('Фильмов в истории:', history.length);

                    var matched = bookmarks.filter(function (card) {
                        return watched[String(card.id)];
                    });

                    log('Найдено совпадений:', matched.length);

                    var removed = 0;

                    function removeNext(index) {
                        if (index >= matched.length) {
                            log('Проверка завершена');
                            log('Удалено из избранного:', removed);

                            running = false;
                            return;
                        }

                        var card = matched[index];

                        try {
                            favorite.remove('book', card);

                            removed++;

                            log(
                                'Удалён:',
                                card.title || card.name,
                                'ID:',
                                card.id
                            );

                            setTimeout(function () {
                                removeNext(index + 1);
                            }, 300);

                        } catch (error) {
                            log('Ошибка удаления:', error);

                            setTimeout(function () {
                                removeNext(index + 1);
                            }, 300);
                        }
                    }

                    removeNext(0);

                })
                .catch(function (error) {
                    log('Ошибка загрузки истории:', error);
                    running = false;
                });
        });
    }

    // Запуск после полной загрузки Lampa
    if (window.appready) {
        clean();
    } else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') {
                clean();
            }
        });
    }

})();
