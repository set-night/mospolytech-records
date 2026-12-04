# Changelog

## [0.4.1](https://github.com/set-night/mospolytech-records/compare/v0.4.0...v0.4.1) (2026-12-04)


### Исправления

* **linux:** приложение запускается из пакета .deb с песочницей Chromium ([730f12a](https://github.com/set-night/mospolytech-records/commit/730f12abadf5dce84e47fa21e543d65950c17036))
* **recorder:** сохраняется доступная часть записи, а после сбоя запись продолжается новым файлом ([730f12a](https://github.com/set-night/mospolytech-records/commit/730f12abadf5dce84e47fa21e543d65950c17036))
* **recordings:** автоочистка сохраняет заменённые и импортированные видео ([730f12a](https://github.com/set-night/mospolytech-records/commit/730f12abadf5dce84e47fa21e543d65950c17036))
* **schedule:** при ошибке в расписании показываются исправные пары или последняя сохранённая версия ([730f12a](https://github.com/set-night/mospolytech-records/commit/730f12abadf5dce84e47fa21e543d65950c17036))
* **updates:** приложение повторяет проверку обновления и учитывает выбранный режим при выходе ([730f12a](https://github.com/set-night/mospolytech-records/commit/730f12abadf5dce84e47fa21e543d65950c17036))

## [0.4.0](https://github.com/set-night/mospolytech-records/compare/v0.3.1...v0.4.0) (2026-11-15)


### Новое

* **net:** расписание загружается заново после сбоя сети, а не через 5 минут ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))
* **updates:** .msi, .deb и macOS получают прямую ссылку на свой установщик ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))
* **updates:** выбор режима обновлений — сами, спрашивать или только сообщать ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))
* **updates:** обновляется сам в фоне, когда приложение свёрнуто и пар нет ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))
* **updates:** уведомления о новой версии, кнопка «Проверить» и карточка «Что нового» ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))


### Исправления

* **settings:** повреждённый файл настроек сохраняется в копию, а не пропадает ([f7a10dd](https://github.com/set-night/mospolytech-records/commit/f7a10dd9ac5bf30c8f77c13d6c271b67ce022a6a))

## [0.3.1](https://github.com/set-night/mospolytech-records/compare/v0.3.0...v0.3.1) (2026-11-10)


### Исправления

* запись, расписание и список записей стали надёжнее: исправлены ошибки, найденные при полной проверке кода ([#9](https://github.com/set-night/mospolytech-records/issues/9)) ([e4bd25d](https://github.com/set-night/mospolytech-records/commit/e4bd25dd58c68052a4a34305e5c0b9e4d2772a5a))

## [0.3.0](https://github.com/set-night/mospolytech-records/compare/v0.2.0...v0.3.0) (2026-11-02)


### Новое

* **ui:** компактная боковая панель, окно удобно и в узком размере ([8284f7a](https://github.com/set-night/mospolytech-records/commit/8284f7a8c78f812ce08afb86b3851947c4005525))

## [0.2.0](https://github.com/set-night/mospolytech-records/compare/v0.1.0...v0.2.0) (2026-11-02)


### Новое

* **app:** обновления в фоне, уведомления о парах и предупреждение о нехватке места ([efa3a9f](https://github.com/set-night/mospolytech-records/commit/efa3a9f50b548014fc3af04c4ade91cb02cba4b9))
* **app:** журнал для диагностики, отключение уведомлений и автоудаление старых записей ([884e99a](https://github.com/set-night/mospolytech-records/commit/884e99ade3f26ca1b253d03690365bcc22e08e6e))
* **recorder:** можно смотреть пару вживую и писать в её чат ([56c48ba](https://github.com/set-night/mospolytech-records/commit/56c48ba59c22443d73d390aa69ef4b0129cf929d))
* **ui:** спокойная серая палитра, цвет — только для акцентов ([096c8a8](https://github.com/set-night/mospolytech-records/commit/096c8a896cd6aea5372ec4b616d5b14a03a25808))


### Исправления

* **recordings:** дата записи без метаданных берётся из имени файла ([cade552](https://github.com/set-night/mospolytech-records/commit/cade552f93c5b9d7c99086a7e1091ddeffa779e2))
