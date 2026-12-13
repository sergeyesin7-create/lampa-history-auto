
(function () {
    'use strict';

    var PLUGIN_NAME = 'AutoRemoveWatchedMovies';
    var VERSION = '1.0.0';

    // Защита от повторной загрузки плагина
    if (window[PLUGIN_NAME]) return;
    window[PLUGIN_NAME] = true;

    function init() {
        if (!window.Lampa || !Lampa.Player || !Lampa.Favorite) {
            console.log('[' + PLUGIN_NAME + '] API Lampa недоступно');
            return;
        }

        function onPlayerStart(data) {
            try {
                if (!data || !data.movie) {
                    console.log('[' + PLUGIN_NAME + '] Нет данных о фильме');
                    return;
                }

                var movie = data.movie;

                // Определяем тип контента
                var type = movie.type || movie.media_type;

                // Строго пропускаем всё, кроме фильмов
                if (type !== 'movie') {
                    console.log(
                        '[' + PLUGIN_NAME + '] Пропуск контента:',
                        type || 'неизвестный тип',
                        movie.title || movie.name || ''
                    );
                    return;
                }

                // Проверяем ID
                if (movie.id === undefined || movie.id === null) {
                    console.log('[' + PLUGIN_NAME + '] Не найден ID фильма');
                    return;
                }

                // Удаляем только из закладок
                Lampa.Favorite.remove('book', {
                    id: movie.id
                });

                console.log(
                    '[' + PLUGIN_NAME + '] Фильм удалён из закладок:',
                    movie.title || movie.name,
                    'ID:',
                    movie.id
                );

            } catch (error) {
                console.error(
                    '[' + PLUGIN_NAME + '] Ошибка:',
                    error
                );
            }
        }

        Lampa.Player.listener.follow('start', onPlayerStart);

        console.log(
            '[' + PLUGIN_NAME + '] Версия ' + VERSION + ' загружена'
        );
    }

    // Ждём полной загрузки Lampa
    if (window.appready) {
        init();
    } else {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') {
                init();
            }
        });
    }

})();
