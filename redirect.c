// Brave compiles its own file from chromium_src in place of Chromium's when there is one.
// Its build does that inside siso (build/config/siso/brave_siso_config.star, __redirect_cc_handler). This does the same for ninja and ccache.
#define _GNU_SOURCE
#include <stdio.h>
#include <string.h>
#include <unistd.h>

int main(int argc, char** argv) {
  static char path[8192];
  for (int i = 1; i + 1 < argc; i++) {
    if (strcmp(argv[i], "-c")) continue;
    const char* file = argv[i + 1];
    const char* slash = strchr(file, '/');
    const char* rest = NULL;
    if (!strncmp(file, "../../", 6)) rest = file + 6;
    else if (!strncmp(file, "gen/", 4)) rest = file + 4;
    else if (slash && !strncmp(slash, "/gen/", 5)) rest = slash + 5;
    if (rest && snprintf(path, sizeof(path), "../../brave/chromium_src/%s", rest) < (int)sizeof(path) && !access(path, R_OK)) argv[i + 1] = path;
    break;
  }
  argv[0] = "ccache";
  execvp("ccache", argv);
  perror("ccache");
  return 127;
}
