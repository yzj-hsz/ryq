import os

from raoyouqu import create_app

app = create_app()

if __name__ == "__main__":
    app_env = os.environ.get("APP_ENV", "development").lower()
    # Werkzeug 调试器暴露在 0.0.0.0 上存在远程代码执行风险，仅开发环境允许 debug。
    # 生产环境请使用 waitress/gunicorn 等 WSGI 服务器运行本应用的 app 对象。
    is_dev = app_env in {"development", "dev", "local"}
    app.run(
        host="127.0.0.1" if is_dev else "0.0.0.0",
        port=5000,
        debug=is_dev,
        threaded=True,
    )
