import os

from raoyouqu import create_app

app = create_app()

if __name__ == "__main__":
    app_env = os.environ.get("APP_ENV", "development").lower()
    # Werkzeug 调试器暴露在 0.0.0.0 上存在远程代码执行风险，仅开发环境允许 debug。
    # 生产环境请使用 waitress/gunicorn 等 WSGI 服务器运行本应用的 app 对象。
    is_dev = app_env in {"development", "dev", "local"}
    # 真机联调：APP_HOST=0.0.0.0 显式对外监听（手机经局域网访问）。
    # 显式对外监听时强制关闭 Werkzeug 调试器，避免调试器暴露带来的 RCE 风险。
    host = os.environ.get("APP_HOST") or ("127.0.0.1" if is_dev else "0.0.0.0")
    expose = host in {"0.0.0.0", "::"}
    app.run(
        host=host,
        port=int(os.environ.get("APP_PORT", "5000")),
        debug=is_dev and not expose,
        threaded=True,
    )
