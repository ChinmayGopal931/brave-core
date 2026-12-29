# Shared settings. W_BASE is the upstream commit the fix sits on, W_HEAD is the fix. Not exported: the build refuses some names.
W_BASE=a795e20ab333bb5391cfc4aa45e06399f2f834d4
W_HEAD=0a72ad5a368608cf018d1f7052b5e6337ad9ddf3
W_PROGRAM=brave_components_unittests
export CCACHE_DIR=/work/ccache CCACHE_MAXSIZE=9G CCACHE_COMPILERCHECK=content CCACHE_NOHASHDIR=1 CCACHE_DEPEND=1
export CCACHE_SLOPPINESS=include_file_mtime,include_file_ctime,time_macros
W_GN_FLAGS="--gn=symbol_level:0 --gn=blink_symbol_level:0 --gn=v8_symbol_level:0 --gn=use_siso:false --gn=cc_wrapper:/work/bin/redirect --gn=clang_use_chrome_plugins:false --gn=use_clang_modules:false"
unset CI
