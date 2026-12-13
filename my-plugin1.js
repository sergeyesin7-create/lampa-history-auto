
(function () {
    'use strict';

    // Защита от повторной инициализации
    if (window.remove_movie_from_bookmarks_plugin) return;
    window.remove_movie_from_bookmarks_plugin = true;

    function init() {
        if (!Lampa.Player || !Lampa.Player.listener) return;

        function onPlayerStart(data) {
            var movie = data && data.movie;

            // Работаем только с фильмами.
            // Сериалы (type: tv) не трогаем.
            if (!movie || movie.type !== 'movie' || !movie.id) return;

            // Удаляем только из закладок.
            // Историю просмотра не затрагиваем.
            Lampa.Favorite.remove('book', {
                id: movie.id
            });
        }

        Lampa.Player.listener.follow('start', onPlayerStart);
    }

    if (window.appready) {
        init();
    } else {
        Lampa.Listener.follow('app', function (e) {
            if (e.type === 'ready') init();
        });
    }
})();
