# Shared settings. BASE is the upstream commit the fix sits on, HEAD_SHA is the fix.
export BASE=a795e20ab333bb5391cfc4aa45e06399f2f834d4
export HEAD_SHA=0a72ad5a368608cf018d1f7052b5e6337ad9ddf3
export TARGET=brave_components_unittests
export CCACHE_DIR=/work/ccache CCACHE_MAXSIZE=9G CCACHE_COMPILERCHECK=content CCACHE_NOHASHDIR=1 CCACHE_DEPEND=1
export CCACHE_SLOPPINESS=include_file_mtime,include_file_ctime,time_macros
export GN_FLAGS="--gn=symbol_level:0 --gn=blink_symbol_level:0 --gn=v8_symbol_level:0 --gn=use_siso:false --gn=cc_wrapper:ccache --gn=clang_use_chrome_plugins:false --gn=use_clang_modules:false"
unset CI
