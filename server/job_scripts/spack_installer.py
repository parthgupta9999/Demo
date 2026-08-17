import os
import sys


class SaiInstaller:
    def __init__(self, directory):
        self.workspace_prefix = directory
        self.config = os.path.join(self.workspace_prefix, ".spack")
        self.spack_prefix = os.path.join(self.workspace_prefix, "spack")
        self.install_tree = os.path.join(self.workspace_prefix, "install")
        self.stage = os.path.join(self.workspace_prefix, "stage")
        self.user_cache = os.path.join(self.workspace_prefix, "user_cache")
        self.source_cache = os.path.join(self.workspace_prefix, "source_cache")
        self.envs_dir = os.path.join(self.workspace_prefix, "environments")
        self.custom_specs = os.path.join(self.workspace_prefix, "custom_specs")

        for directory in [
            self.workspace_prefix,
            self.config,
            self.install_tree,
            self.stage,
            self.envs_dir,
            self.custom_specs,
        ]:
            if not os.path.isdir(directory):
                os.mkdir(directory)

        self.next_env_num = 0
        for env_dir in os.listdir(self.envs_dir):
            if env_dir[:3] != "SAI":
                continue
            self.next_env_num = max(self.next_env_num, int(env_dir[3:]) + 1)

    def install_spack(self):
        import subprocess

        def create_spack_yaml(config, install_tree, source_cache, stage):
            yaml_name = os.path.join(config, "config.yaml")

            yaml_contents = """config:
  install_tree:
    root: {0}
  source_cache: {1}
  build_stage:
  - $tempdir/$user/spack-stage
  - {2}
            """.format(
                install_tree, source_cache, stage
            )

            with open(yaml_name, "w") as file:
                file.write(yaml_contents)

        completed_proc = subprocess.run(
            [
                "git",
                "clone",
                "-c",
                "feature.manyFiles=true",
                "https://github.com/spack/spack",
                "-b",
                "releases/v0.19",
                self.spack_prefix,
            ],
            capture_output=True,
        )
        if completed_proc.returncode != 0:
            raise RuntimeError(
                "Failed to install spack. git returned '"
                + str(completed_proc.returncode)
                + "':\n",
                completed_proc.stderr.decode("utf-8"),
            )

        create_spack_yaml(self.config, self.install_tree, self.source_cache, self.stage)

    def init_spack(self):
        # make spack libs importable
        spack_lib_path = os.path.join(self.spack_prefix, "lib", "spack")
        sys.path.insert(0, spack_lib_path)

        # same with the spack provided external libs
        spack_external_libs = os.path.join(spack_lib_path, "external")

        # might need some compatibility libs
        if sys.version_info[:2] <= (2, 7):
            sys.path.insert(0, os.path.join(spack_external_libs, "py2"))

        sys.path.insert(0, spack_external_libs)

        import spack
        import spack.main
        import spack.config

        # TODO: is there a better way to remove the 'user' configuration scope
        for scope in spack.config.config.file_scopes:
            if scope.name[:8] == "defaults":
                continue
            if scope.name[:6] == "system":
                continue
            spack.config.config.remove_scope(scope.name)
        spack.config.config.push_scope(spack.config.ConfigScope("SAI", self.config))

        # TODO: Find a way to find compilers not in the current executable path
        compiler = spack.main.SpackCommand("compiler")
        compiler("find")

        # external = spack.main.SpackCommand('external')
        # external('find')

    def create_specs(self, packages):
        import spack
        import spack.repo

        def top_sort(i, packages, top_sort_packages, sorting_info):
            if sorting_info[i][0]:
                return (top_sort_packages, sorting_info)
            if sorting_info[i][1]:
                raise RuntimeError(
                    "Circular dependency involving", package.name, "detected."
                )

            sorting_info[i][1] = True

            if not spack.repo.path.exists(packages[i]):
                raise RuntimeError(
                    'No package "' + packages[i] + '" available through spack.'
                )

            package = spack.repo.path.get(packages[i])

            possible_dependencies = package.possible_dependencies(transitive=False)

            for j in range(len(packages)):
                if sorting_info[j][0] or sorting_info[j][1]:
                    continue
                if i == j:
                    continue
                if packages[j] in possible_dependencies:
                    top_sort_packages, sorting_info = top_sort(
                        j, packages, top_sort_packages, sorting_info
                    )
            top_sort_packages.append((package, possible_dependencies))
            sorting_info[i][0] = True
            sorting_info[i][1] = False
            return (top_sort_packages, sorting_info)

        top_sort_packages = []
        sorting_info = [[False, False] for i in range(len(packages))]
        for i in range(len(packages)):
            top_sort_packages, sorting_info = top_sort(
                i, packages, top_sort_packages, sorting_info
            )
        if len(top_sort_packages) != len(packages):
            raise RuntimeError(
                "Topologically sorted packages array has incorrect length."
            )

        specs = []
        non_root_specs = set()
        for package, possible_dependencies in top_sort_packages:
            spec = self.create_spec(package, top_sort_packages)
            for j in range(len(top_sort_packages)):
                possible_dep = top_sort_packages[j][0]
                if package == possible_dep:
                    break
                if possible_dep.name in possible_dependencies:
                    spec += " ^" + specs[j]
                    non_root_specs.add(j)
            spec = " ^".join(list(dict.fromkeys(spec.split(" ^"))))
            specs.append(spec)

        non_root_specs = list(non_root_specs)
        non_root_specs.sort()
        non_root_specs = non_root_specs[::-1]
        for j in non_root_specs:
            del specs[j]
        return specs

    def create_spec(self, package, top_sort_packages):
        def variant_to_string(name, value):
            lowercase = value.lower()
            true_strings = ["true", "yes"]
            false_strings = ["false", "no"]

            if lowercase in true_strings:
                return " +{0}".format(name)

            if lowercase in false_strings:
                return " ~{0}".format(name)

            return " {0}={1}".format(name, value)

        spec = package.name
        ini = os.path.join(self.custom_specs, package.name + ".ini")
        if os.path.exists(ini):
            import configparser

            config = configparser.ConfigParser()
            config.read(ini)

            if "main" in config:
                if "version" in config["main"]:
                    spec += "@{0}".format(config["main"]["version"])

            if "compiler" in config:
                spec += "%{0}@{1}".format(
                    config["compiler"]["name"], config["compiler"]["version"]
                )

            if package.name == "py-horovod":
                for dep, dep_deps in top_sort_packages:
                    if package == dep:
                        break

                    if "py-tensorflow" == dep.name:
                        spec += " frameworks=tensorflow"
                        break

                    if "py-torch" == dep.name:
                        spec += " frameworks=pytorch"
                        break

            if "variants" in config:
                for name, value in config["variants"].items():
                    spec += variant_to_string(name, value)

        return spec

    def find_existing_env(self, specs):
        import spack
        import spack.environment

        for env_dir in os.listdir(self.envs_dir):
            env_dir = os.path.join(self.envs_dir, env_dir)
            if spack.environment.environment.is_env_dir(env_dir):
                ev = spack.environment.Environment(os.path.join(self.envs_dir, env_dir))
                specs_satisfied = True
                for spec in specs:
                    matching_spec = ev.matching_spec(spec)
                    if matching_spec == None:
                        specs_satisfied = False
                        break
                if specs_satisfied:
                    return ev

        return None

    def create_env(self):
        import spack
        import spack.environment

        new_env_name = "SAI" + str(self.next_env_num)
        self.next_env_num = self.next_env_num + 1
        env_dir = os.path.join(self.envs_dir, new_env_name)

        print("Created new environment", env_dir)

        return env_dir

    def install(self, packages):
        f = open("spack.txt", "w")
        if not os.path.isdir(self.spack_prefix):
            try:
                self.install_spack()
            except Exception as ex:
                print("Failed to install spack")
                print(ex)
                return None

        try:
            import spack
        except ImportError:
            self.init_spack()

        import spack
        import spack.environment

        try:
            specs = self.create_specs(packages)
            f.write("specs are " + str(specs))
        except RuntimeError as ex:
            f.write("Error raised when create spack specs.")
            f.write(str(ex))
            return None

        ev = self.find_existing_env(specs)
        if not ev:
            env_dir = self.create_env()
            ev = spack.environment.Environment(env_dir)
            spack.environment.activate(ev)
            for spec in specs:
                ev.add(spec)

            try:
                ev.concretize()
            except RuntimeError as ex:
                f.write(
                    "Spack raised an exception during concretization of" + str(specs)
                )
                f.write(str(ex))
                return None
            f.write("5 " + str(packages))
            ev.write()
            f.write("6 " + str(packages))
        else:
            print("Using existing env", ev.name)
            spack.environment.activate(ev)

        install = spack.main.SpackCommand("install")
        try:
            install("--reuse")
        except RuntimeError as ex:
            print("Spack raised an exception during install.")
            print(ex)
            return None

        install_dirs = []
        for package in packages:
            matching_spec = ev.matching_spec(package)
            install_dirs.append(matching_spec.prefix)

        # do the verify
        f.close()
        return (install_dirs, ev.name)

    def verify_packages(packages):
        for package in packages:
            try:
                result = subprocess.run(
                    ["spack", "verify", package], capture_output=True, text=True
                )
                if result.returncode != 0:
                    print(
                        f"Verification of package {package} failed with error message: {result.stderr}"
                    )
                    return -1
            except Exception as e:
                print(f"Verification of package {package} failed with error: {e}")
                return -1
        return 0
